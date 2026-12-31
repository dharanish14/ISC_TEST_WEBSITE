import fs from "node:fs/promises"; import path from "node:path"; import {fileURLToPath} from "node:url";
const here=path.dirname(fileURLToPath(import.meta.url)); const file=process.env.DATA_FILE||path.resolve(here,"../data/db.json");
export async function read(){try{return JSON.parse(await fs.readFile(file,"utf8"))}catch(e){if(e.code!=="ENOENT")throw e;const d={employees:[],entitlements:[]};await write(d);return d}}
export async function write(d){await fs.mkdir(path.dirname(file),{recursive:true});const tmp=file+".tmp";await fs.writeFile(tmp,JSON.stringify(d,null,2));await fs.rename(tmp,file)}
