import express from "express";
import cors from "cors";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { query, ensureSchema, mapEmployee, employeeColumns } from "./store.js";

const app = express();
const port = process.env.PORT || 4000;
const here = path.dirname(fileURLToPath(import.meta.url));
const dist = path.resolve(here, "../../client/dist");
if (process.env.CORS_ORIGIN) app.use(cors({ origin: process.env.CORS_ORIGIN.split(",").map(x=>x.trim()), credentials: true }));
app.use(express.json({ limit: "1mb" }));


import crypto from "node:crypto";

const authSecret = process.env.AUTH_SECRET;
const adminUser = process.env.AUTH_ADMIN_USERNAME;
const adminPass = process.env.AUTH_ADMIN_PASSWORD;
const viewerUser = process.env.AUTH_VIEWER_USERNAME;
const viewerPass = process.env.AUTH_VIEWER_PASSWORD;
if (!authSecret || authSecret.length < 32 || !adminUser || !adminPass) {
  throw new Error("Authentication is not configured. Set AUTH_SECRET (32+ chars), AUTH_ADMIN_USERNAME and AUTH_ADMIN_PASSWORD.");
}
const sign = value => crypto.createHmac("sha256", authSecret).update(value).digest("base64url");
const issueToken = user => {
  const payload = Buffer.from(JSON.stringify({sub:user.username,role:user.role,exp:Date.now()+8*60*60*1000})).toString("base64url");
  return payload+"."+sign(payload);
};
const readToken = token => {
  if (!token || !token.includes(".")) return null;
  const [payload, signature] = token.split(".");
  const expected = Buffer.from(sign(payload));
  const actual = Buffer.from(signature || "");
  if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) return null;
  try { const data=JSON.parse(Buffer.from(payload,"base64url").toString()); return data.exp>Date.now()?data:null; } catch { return null; }
};
const cookieOptions = "Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=28800";
const requireAuth = (q,s,next) => {
  const token=(q.headers.cookie||"").split(";").map(x=>x.trim()).find(x=>x.startsWith("northstar_session="))?.slice(18);
  const user=readToken(token);
  if(!user)return s.status(401).json({error:"Authentication required"});
  q.user=user; next();
};
const requireAdmin = (q,s,next) => q.user?.role==="admin" ? next() : s.status(403).json({error:"Administrator permission required"});
app.post("/api/auth/login",(q,s)=>{
  const {username,password}=q.body||{};
  const validAdmin=username===adminUser && typeof password==="string" && password===adminPass;
  const validViewer=!!viewerUser && !!viewerPass && username===viewerUser && typeof password==="string" && password===viewerPass;
  if(!validAdmin&&!validViewer)return s.status(401).json({error:"Invalid username or password"});
  const user={username,role:validAdmin?"admin":"viewer"};
  s.setHeader("Set-Cookie","northstar_session="+issueToken(user)+"; "+cookieOptions);
  s.json({user});
});
app.post("/api/auth/logout",(_q,s)=>{s.setHeader("Set-Cookie","northstar_session=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0");s.json({ok:true});});
app.get("/api/auth/me",requireAuth,(q,s)=>s.json({user:{username:q.user.sub,role:q.user.role}}));

const fields = ["username","employeeId","firstname","lastname","preferredName","email","department","location","employeeType","company","description","status"];
const clean = x => String(x ?? "").trim();
const normalize = (x, old = {}) => Object.fromEntries(fields.map(k => [k, clean(x[k] ?? old[k] ?? "")]));
const validate = e => !e.username ? "Username is required." : !e.firstname ? "First name is required." : !/^\S+@\S+\.\S+$/.test(e.email) ? "Valid email is required." : !e.department ? "Department is required." : null;
const values = e => [e.username,e.employeeId,e.firstname,e.lastname,e.preferredName,e.email,e.department,e.location,e.employeeType,e.company,e.description || `${e.employeeType} - ${e.department}`,e.status || "active"];

app.get("/api/health", async (_q,s) => {
  try { const r=await query("SELECT COUNT(*)::int AS employees FROM employees"); s.json({status:"ok",database:"Neon PostgreSQL",employees:r.rows[0].employees}); }
  catch (e) { s.status(503).json({status:"error",error:"Database unavailable"}); }
});
app.use("/api", requireAuth);

app.get("/api/stats", async (_q,s) => {
  const r=await query(`SELECT COUNT(*)::int AS total,
    COUNT(*) FILTER (WHERE status='active')::int AS active,
    COUNT(*) FILTER (WHERE status<>'active')::int AS inactive,
    COUNT(*) FILTER (WHERE employee_type ~* 'contractor|intern')::int AS contractors
    FROM employees`);
  const d=await query("SELECT COALESCE(NULLIF(department,''),'Unassigned') AS name, COUNT(*)::int AS value FROM employees GROUP BY 1 ORDER BY 1");
  s.json({...r.rows[0],departments:d.rows});
});
app.get("/api/employees", async (q,s) => {
  const search=clean(q.query.search), dep=clean(q.query.department), status=clean(q.query.status).toLowerCase();
  const clauses=[], params=[];
  if(search){params.push(`%${search}%`);clauses.push(`(username ILIKE ${params.length} OR employee_id ILIKE ${params.length} OR firstname ILIKE ${params.length} OR lastname ILIKE ${params.length} OR email ILIKE ${params.length} OR department ILIKE ${params.length} OR company ILIKE ${params.length})`);}
  if(dep && dep!=="All departments"){params.push(dep);clauses.push(`department=$${params.length}`);}
  if(status && status!=="all"){params.push(status);clauses.push(`LOWER(status)=$${params.length}`);}
  const where=clauses.length?` WHERE ${clauses.join(" AND ")}`:"";
  const count=await query(`SELECT COUNT(*)::int AS total FROM employees${where}`,params);
  const page=Math.max(1,Number(q.query.page)||1), limit=Math.min(100,Math.max(1,Number(q.query.limit)||100));
  const rows=await query(`SELECT ${employeeColumns} FROM employees${where} ORDER BY id LIMIT $${params.length+1} OFFSET $${params.length+2}`,[...params,limit,(page-1)*limit]);
  s.json({data:rows.rows.map(mapEmployee),total:count.rows[0].total,page,limit});
});
app.get("/api/employees/:id", async (q,s) => {
  const r=await query(`SELECT ${employeeColumns} FROM employees WHERE id=$1`,[q.params.id]);
  r.rowCount?s.json(mapEmployee(r.rows[0])):s.status(404).json({error:"Employee not found"});
});
app.post("/api/employees", requireAdmin, async (q,s) => {
  const e=normalize(q.body); e.status=e.status||"active";
  const err=validate(e); if(err)return s.status(400).json({error:err});
  try {
    const r=await query(`INSERT INTO employees (username,employee_id,firstname,lastname,preferred_name,email,department,location,employee_type,company,description,status,application_user)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::jsonb) RETURNING ${employeeColumns}`,
    [...values(e),JSON.stringify(Array.isArray(q.body.applicationUser)?q.body.applicationUser:[])]);
    s.status(201).json(mapEmployee(r.rows[0]));
  } catch(err){ if(err.code==="23505")return s.status(409).json({error:"Username or email already exists"}); throw err; }
});
app.put("/api/employees/:id", requireAdmin, async (q,s) => {
  const e=normalize(q.body), err=validate(e); if(err)return s.status(400).json({error:err});
  try {
    const r=await query(`UPDATE employees SET username=$1,employee_id=$2,firstname=$3,lastname=$4,preferred_name=$5,email=$6,department=$7,location=$8,employee_type=$9,company=$10,description=$11,status=$12,updated_at=NOW()
    WHERE id=$13 RETURNING ${employeeColumns}`,[...values(e),q.params.id]);
    r.rowCount?s.json(mapEmployee(r.rows[0])):s.status(404).json({error:"Employee not found"});
  } catch(err){if(err.code==="23505")return s.status(409).json({error:"Username or email already exists"});throw err;}
});
app.patch("/api/employees/:id", requireAdmin, async (q,s) => {
  const old=await query(`SELECT ${employeeColumns} FROM employees WHERE id=$1`,[q.params.id]);
  if(!old.rowCount)return s.status(404).json({error:"Employee not found"});
  const prior=mapEmployee(old.rows[0]), e=normalize(q.body,prior), err=validate(e); if(err)return s.status(400).json({error:err});
  try {
    const r=await query(`UPDATE employees SET username=$1,employee_id=$2,firstname=$3,lastname=$4,preferred_name=$5,email=$6,department=$7,location=$8,employee_type=$9,company=$10,description=$11,status=$12,application_user=$13::jsonb,updated_at=NOW()
    WHERE id=$14 RETURNING ${employeeColumns}`,[...values(e),JSON.stringify(q.body.applicationUser ?? prior.applicationUser),q.params.id]);
    s.json(mapEmployee(r.rows[0]));
  } catch(err){if(err.code==="23505")return s.status(409).json({error:"Username or email already exists"});throw err;}
});
app.delete("/api/employees/:id", requireAdmin, async (q,s) => {
  const r=await query(`DELETE FROM employees WHERE id=$1 RETURNING ${employeeColumns}`,[q.params.id]);
  r.rowCount?s.json({message:"Deleted one employee",deleted:mapEmployee(r.rows[0])}):s.status(404).json({error:"Employee not found"});
});
app.get("/api/entitlements", async (_q,s) => {
  const r=await query("SELECT id,name,description,type FROM entitlements ORDER BY id"); s.json(r.rows);
});
app.use(express.static(dist));
app.get("*",(q,s)=>q.path.startsWith("/api/")?s.status(404).json({error:"API endpoint not found"}):s.sendFile(path.join(dist,"index.html"),e=>e&&s.status(404).send("Build frontend first")));
app.use((err,_q,s,_n)=>{console.error(err);s.status(500).json({error:"Internal server error"});});

await ensureSchema();
app.listen(port,()=>console.log("Northstar API listening on "+port));
