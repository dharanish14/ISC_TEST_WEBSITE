import express from "express";
import cors from "cors";
import path from "node:path";
import { fileURLToPath } from "node:url";
import crypto from "node:crypto";
import { promisify } from "node:util";
import { query, ensureSchema, mapEmployee, employeeColumns } from "./store.js";

const scrypt = promisify(crypto.scrypt);
const app = express();
const port = process.env.PORT || 4000;
const here = path.dirname(fileURLToPath(import.meta.url));
const dist = path.resolve(here, "../../client/dist");
if (process.env.CORS_ORIGIN) app.use(cors({ origin: process.env.CORS_ORIGIN.split(",").map(x=>x.trim()), credentials: true }));
app.use(express.json({ limit: "1mb" }));

const authSecret = process.env.AUTH_SECRET;
const adminUser = process.env.AUTH_ADMIN_USERNAME;
const adminPass = process.env.AUTH_ADMIN_PASSWORD;
const viewerUser = process.env.AUTH_VIEWER_USERNAME;
const viewerPass = process.env.AUTH_VIEWER_PASSWORD;
if (!authSecret || authSecret.length < 32 || !adminUser || !adminPass) throw new Error("Authentication is not configured. Set AUTH_SECRET (32+ chars), AUTH_ADMIN_USERNAME and AUTH_ADMIN_PASSWORD.");

const sign = value => crypto.createHmac("sha256", authSecret).update(value).digest("base64url");
const issueToken = user => {
  const payload = Buffer.from(JSON.stringify({ uid:user.id, sub:user.username, exp:Date.now()+8*60*60*1000 })).toString("base64url");
  return payload+"."+sign(payload);
};
const readToken = token => {
  if (!token || !token.includes(".")) return null;
  const [payload, signature] = token.split(".");
  const expected = Buffer.from(sign(payload)), actual = Buffer.from(signature || "");
  if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) return null;
  try { const data=JSON.parse(Buffer.from(payload,"base64url").toString()); return data.exp>Date.now()?data:null; } catch { return null; }
};
const cookieOptions = "Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=28800";
const setSession = (res,user) => res.setHeader("Set-Cookie","northstar_session="+issueToken(user)+"; "+cookieOptions);
const hashPassword = async password => {
  const salt=crypto.randomBytes(16).toString("hex");
  const key=await scrypt(password,salt,64);
  return salt+":"+Buffer.from(key).toString("hex");
};
const verifyPassword = async (password,stored) => {
  try {
    const [salt,hex]=String(stored).split(":");
    const expected=Buffer.from(hex,"hex"), actual=Buffer.from(await scrypt(password,salt,64));
    return expected.length===actual.length && crypto.timingSafeEqual(expected,actual);
  } catch { return false; }
};
const requireAuth = async (q,s,next) => {
  try {
    const authorization=String(q.headers.authorization||"");
    if(authorization.startsWith("Bearer ")) {
      const presented=authorization.slice(7).trim();
      if(!presented || presented.length>256)return s.status(401).json({error:"Invalid API token"});
      const tokenHash=crypto.createHash("sha256").update(presented).digest("hex");
      const found=await query(`SELECT t.id AS token_id,u.id,u.username,u.email,u.full_name,u.role,u.status
        FROM api_tokens t JOIN app_users u ON u.id=t.user_id
        WHERE t.token_hash=$1 AND t.revoked_at IS NULL`,[tokenHash]);
      if(!found.rowCount || found.rows[0].status!=="active")return s.status(401).json({error:"Invalid or revoked API token"});
      const row=found.rows[0];
      q.user={id:Number(row.id),username:row.username,email:row.email,fullName:row.full_name,role:row.role,authType:"api_token",apiTokenId:Number(row.token_id)};
      query("UPDATE api_tokens SET last_used_at=NOW() WHERE id=$1",[row.token_id]).catch(()=>{});
      return next();
    }
    const raw=(q.headers.cookie||"").split(";").map(x=>x.trim()).find(x=>x.startsWith("northstar_session="))?.slice(18);
    const token=readToken(raw);
    if(!token)return s.status(401).json({error:"Authentication required"});
    if(token.uid){
      const result=await query("SELECT id,username,email,full_name,role,status FROM app_users WHERE id=$1",[token.uid]);
      if(!result.rowCount || result.rows[0].status!=="active")return s.status(401).json({error:"Account is not active"});
      q.user={id:Number(result.rows[0].id),username:result.rows[0].username,email:result.rows[0].email,fullName:result.rows[0].full_name,role:result.rows[0].role};
    } else {
      // Upgrade an existing pre-deployment cookie to the matching database account.
      const legacy=await query("SELECT id,username,email,full_name,role,status FROM app_users WHERE LOWER(username)=LOWER($1)",[token.sub]);
      if(legacy.rowCount && legacy.rows[0].status==="active") {
        const row=legacy.rows[0];
        q.user={id:Number(row.id),username:row.username,email:row.email,fullName:row.full_name,role:row.role};
      } else if(legacy.rowCount) return s.status(401).json({error:"Account is not active"});
      else q.user={username:token.sub,role:token.role};
    }
    next();
  } catch(err){ next(err); }
};
const requireAdmin = (q,s,next) => q.user?.role==="admin" ? next() : s.status(403).json({error:"Administrator permission required"});

app.post("/api/auth/register", async (q,s) => {
  const fullName=String(q.body?.fullName||"").trim(), username=String(q.body?.username||"").trim(), email=String(q.body?.email||"").trim().toLowerCase(), password=q.body?.password;
  if(!fullName || !username || !/^\S+@\S+\.\S+$/.test(email) || typeof password!=="string" || password.length<8)
    return s.status(400).json({error:"Enter your name, username, valid email and a password with at least 8 characters."});
  try {
    const passwordHash=await hashPassword(password);
    const created=await query("INSERT INTO app_users(username,email,full_name,password_hash,role,status) VALUES($1,$2,$3,$4,'viewer','pending') RETURNING id,username,email,full_name,created_at",[username,email,fullName,passwordHash]);
    const u=created.rows[0];
    await query("INSERT INTO admin_notifications(user_id,kind,title,details) VALUES($1,'registration',$2,$3)",[u.id,"New account registration",`${u.full_name} (${u.username}) registered with ${u.email}. Approval is required.`]);
    s.status(201).json({message:"Registration submitted. An administrator must approve your account before you can sign in."});
  } catch(err){ if(err.code==="23505")return s.status(409).json({error:"That username or email is already registered."}); throw err; }
});
app.post("/api/auth/login", async (q,s) => {
  const username=String(q.body?.username||"").trim(), password=q.body?.password;
  if(typeof password!=="string")return s.status(400).json({error:"Enter your username and password."});
  const result=await query("SELECT id,username,email,full_name,password_hash,role,status FROM app_users WHERE LOWER(username)=LOWER($1)",[username]);
  if(!result.rowCount)return s.status(401).json({error:"Invalid username or password"});
  const row=result.rows[0];
  if(row.status==="pending")return s.status(403).json({error:"Your registration is waiting for administrator approval."});
  if(row.status!=="active")return s.status(403).json({error:"This account is not active. Contact an administrator."});
  if(!await verifyPassword(password,row.password_hash))return s.status(401).json({error:"Invalid username or password"});
  const user={id:Number(row.id),username:row.username,email:row.email,fullName:row.full_name,role:row.role};
  setSession(s,user); s.json({user});
});
app.post("/api/auth/logout",(_q,s)=>{s.setHeader("Set-Cookie","northstar_session=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0");s.json({ok:true});});
app.get("/api/auth/me",requireAuth,(q,s)=>s.json({user:q.user}));
app.post("/api/auth/change-password",requireAuth,async(q,s)=>{
  const current=q.body?.currentPassword, next=q.body?.newPassword;
  if(typeof current!=="string" || typeof next!=="string" || next.length<8)return s.status(400).json({error:"Enter your current password and a new password of at least 8 characters."});
  if(!q.user.id)return s.status(400).json({error:"Password changes are available for database accounts. Ask the administrator to migrate this legacy account."});
  const found=await query("SELECT password_hash FROM app_users WHERE id=$1",[q.user.id]);
  if(!found.rowCount || !await verifyPassword(current,found.rows[0].password_hash))return s.status(400).json({error:"Current password is incorrect."});
  await query("UPDATE app_users SET password_hash=$1,updated_at=NOW() WHERE id=$2",[await hashPassword(next),q.user.id]);
  s.json({message:"Password updated successfully."});
});

const fields = ["username","employeeId","firstname","lastname","preferredName","email","department","location","employeeType","company","description","status"];
const clean = x => String(x ?? "").trim();
const normalize = (x, old = {}) => Object.fromEntries(fields.map(k => [k, clean(x[k] ?? old[k] ?? "")]));
const validate = e => !e.username ? "Username is required." : !e.firstname ? "First name is required." : !/^\S+@\S+\.\S+$/.test(e.email) ? "Valid email is required." : !e.department ? "Department is required." : null;
const values = e => [e.username,e.employeeId,e.firstname,e.lastname,e.preferredName,e.email,e.department,e.location,e.employeeType,e.company,e.description || `${e.employeeType} - ${e.department}`,e.status || "active"];

app.get("/api/health", async (_q,s) => {
  try { const r=await query("SELECT COUNT(*)::int AS employees FROM employees"); s.json({status:"ok",database:"Neon PostgreSQL",employees:r.rows[0].employees}); }
  catch { s.status(503).json({status:"error",error:"Database unavailable"}); }
});
app.use("/api", requireAuth);

app.get("/api/admin/registrations",requireAdmin,async(_q,s)=>{
  const r=await query("SELECT id,username,email,full_name,status,created_at FROM app_users WHERE status IN ('pending','rejected') ORDER BY created_at DESC");
  const n=await query("SELECT id,title,details,is_read,created_at FROM admin_notifications ORDER BY created_at DESC LIMIT 30");
  s.json({registrations:r.rows,notifications:n.rows,unread:n.rows.filter(x=>!x.is_read).length});
});
app.get("/api/admin/users",requireAdmin,async(_q,s)=>{
  const r=await query("SELECT id,username,email,full_name,role,status,created_at FROM app_users ORDER BY created_at DESC");
  s.json(r.rows);
});
app.get("/api/admin/api-tokens",requireAdmin,async(q,s)=>{
  const r=await query(`SELECT id,name,token_prefix,created_at,last_used_at,revoked_at
    FROM api_tokens WHERE user_id=$1 ORDER BY created_at DESC`,[q.user.id]);
  s.json(r.rows);
});
app.post("/api/admin/api-tokens",requireAdmin,async(q,s)=>{
  const name=String(q.body?.name||"").trim();
  if(!name || name.length>80)return s.status(400).json({error:"Enter a token name (1–80 characters)."});
  const token="nst_"+crypto.randomBytes(32).toString("base64url");
  const tokenHash=crypto.createHash("sha256").update(token).digest("hex");
  const prefix=token.slice(0,12);
  const r=await query(`INSERT INTO api_tokens(user_id,name,token_hash,token_prefix)
    VALUES($1,$2,$3,$4) RETURNING id,name,token_prefix,created_at`,[q.user.id,name,tokenHash,prefix]);
  s.status(201).json({token,...r.rows[0],warning:"Copy this token now. It cannot be displayed again."});
});
app.delete("/api/admin/api-tokens/:id",requireAdmin,async(q,s)=>{
  const r=await query(`UPDATE api_tokens SET revoked_at=NOW()
    WHERE id=$1 AND user_id=$2 AND revoked_at IS NULL RETURNING id,name,revoked_at`,[q.params.id,q.user.id]);
  r.rowCount?s.json({message:"API token revoked.",token:r.rows[0]}):s.status(404).json({error:"Active API token not found."});
});
app.patch("/api/admin/registrations/:id",requireAdmin,async(q,s)=>{
  const decision=q.body?.decision;
  if(!["approve","reject"].includes(decision))return s.status(400).json({error:"Decision must be approve or reject."});
  const status=decision==="approve"?"active":"rejected";
  const r=await query("UPDATE app_users SET status=$1,updated_at=NOW() WHERE id=$2 AND status='pending' RETURNING id,username,email,full_name,status",[status,q.params.id]);
  if(!r.rowCount)return s.status(404).json({error:"Pending registration not found."});
  await query("INSERT INTO admin_notifications(user_id,kind,title,details) VALUES($1,'registration_review',$2,$3)",[r.rows[0].id,decision==="approve"?"Registration approved":"Registration rejected",`${r.rows[0].full_name} (${r.rows[0].username}) was ${status}.`]);
  s.json(r.rows[0]);
});
app.patch("/api/admin/notifications/read",requireAdmin,async(_q,s)=>{
  await query("UPDATE admin_notifications SET is_read=TRUE WHERE is_read=FALSE");s.json({ok:true});
});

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
  if(search){params.push(`%${search}%`);clauses.push(`(username ILIKE $${params.length} OR employee_id ILIKE $${params.length} OR firstname ILIKE $${params.length} OR lastname ILIKE $${params.length} OR email ILIKE $${params.length} OR department ILIKE $${params.length} OR company ILIKE $${params.length})`);}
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
// Seed legacy environment accounts once; existing database passwords are never overwritten.
for (const seed of [{username:adminUser,password:adminPass,role:"admin"},{username:viewerUser,password:viewerPass,role:"viewer"}]) {
  if(!seed.username || !seed.password)continue;
  const exists=await query("SELECT id FROM app_users WHERE LOWER(username)=LOWER($1)",[seed.username]);
  if(!exists.rowCount) {
    const email=`${seed.username.toLowerCase().replace(/[^a-z0-9._-]/g,"") }@northstar.local`;
    await query("INSERT INTO app_users(username,email,full_name,password_hash,role,status) VALUES($1,$2,$1,$3,$4,'active') ON CONFLICT DO NOTHING",[seed.username,email,await hashPassword(seed.password),seed.role]);
  }
}
app.listen(port,()=>console.log("Northstar API listening on "+port));
