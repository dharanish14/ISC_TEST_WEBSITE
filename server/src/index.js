import express from "express";
import cors from "cors";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { query, ensureSchema, mapEmployee, employeeColumns } from "./store.js";

const app = express();
const port = process.env.PORT || 4000;
const here = path.dirname(fileURLToPath(import.meta.url));
const dist = path.resolve(here, "../../client/dist");
app.use(cors({ origin: process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(",").map(x=>x.trim()) : true }));
app.use(express.json({ limit: "1mb" }));

const fields = ["username","employeeId","firstname","lastname","preferredName","email","department","location","employeeType","company","description","status"];
const clean = x => String(x ?? "").trim();
const normalize = (x, old = {}) => Object.fromEntries(fields.map(k => [k, clean(x[k] ?? old[k] ?? "")]));
const validate = e => !e.username ? "Username is required." : !e.firstname ? "First name is required." : !/^\\S+@\\S+\\.\\S+$/.test(e.email) ? "Valid email is required." : !e.department ? "Department is required." : null;
const values = e => [e.username,e.employeeId,e.firstname,e.lastname,e.preferredName,e.email,e.department,e.location,e.employeeType,e.company,e.description || `${e.employeeType} - ${e.department}`,e.status || "active"];

app.get("/api/health", async (_q,s) => {
  try { const r=await query("SELECT COUNT(*)::int AS employees FROM employees"); s.json({status:"ok",database:"Neon PostgreSQL",employees:r.rows[0].employees}); }
  catch (e) { s.status(503).json({status:"error",error:"Database unavailable"}); }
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
  if(search){params.push(`%${search}%`);clauses.push(`(username ILIKE $ ${params.length} OR employee_id ILIKE $${params.length} OR firstname ILIKE $${params.length} OR lastname ILIKE $${params.length} OR email ILIKE $${params.length} OR department ILIKE $${params.length} OR company ILIKE $${params.length})`.replace("$ ","$"));}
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
app.post("/api/employees", async (q,s) => {
  const e=normalize(q.body); e.status=e.status||"active";
  const err=validate(e); if(err)return s.status(400).json({error:err});
  try {
    const r=await query(`INSERT INTO employees (username,employee_id,firstname,lastname,preferred_name,email,department,location,employee_type,company,description,status,application_user)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::jsonb) RETURNING ${employeeColumns}`,
    [...values(e),JSON.stringify(Array.isArray(q.body.applicationUser)?q.body.applicationUser:[])]);
    s.status(201).json(mapEmployee(r.rows[0]));
  } catch(err){ if(err.code==="23505")return s.status(409).json({error:"Username or email already exists"}); throw err; }
});
app.put("/api/employees/:id", async (q,s) => {
  const e=normalize(q.body), err=validate(e); if(err)return s.status(400).json({error:err});
  try {
    const r=await query(`UPDATE employees SET username=$1,employee_id=$2,firstname=$3,lastname=$4,preferred_name=$5,email=$6,department=$7,location=$8,employee_type=$9,company=$10,description=$11,status=$12,updated_at=NOW()
    WHERE id=$13 RETURNING ${employeeColumns}`,[...values(e),q.params.id]);
    r.rowCount?s.json(mapEmployee(r.rows[0])):s.status(404).json({error:"Employee not found"});
  } catch(err){if(err.code==="23505")return s.status(409).json({error:"Username or email already exists"});throw err;}
});
app.patch("/api/employees/:id", async (q,s) => {
  const old=await query(`SELECT ${employeeColumns} FROM employees WHERE id=$1`,[q.params.id]);
  if(!old.rowCount)return s.status(404).json({error:"Employee not found"});
  const prior=mapEmployee(old.rows[0]), e=normalize(q.body,prior), err=validate(e); if(err)return s.status(400).json({error:err});
  try {
    const r=await query(`UPDATE employees SET username=$1,employee_id=$2,firstname=$3,lastname=$4,preferred_name=$5,email=$6,department=$7,location=$8,employee_type=$9,company=$10,description=$11,status=$12,application_user=$13::jsonb,updated_at=NOW()
    WHERE id=$14 RETURNING ${employeeColumns}`,[...values(e),JSON.stringify(q.body.applicationUser ?? prior.applicationUser),q.params.id]);
    s.json(mapEmployee(r.rows[0]));
  } catch(err){if(err.code==="23505")return s.status(409).json({error:"Username or email already exists"});throw err;}
});
app.delete("/api/employees/:id", async (q,s) => {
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
