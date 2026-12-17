import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";

const db = new PGlite();
for (const file of ["tests/local_shim.sql", "supabase/migrations/0001_init.sql", "supabase/migrations/0002_rls_fixes.sql", "supabase/migrations/0003_backend_metrics.sql"]) {
  await db.exec(readFileSync(new URL("../"+file, import.meta.url),"utf8"));
}
await db.exec("insert into sites values ('s','Synthetic','Test')");
const ids = [crypto.randomUUID(), crypto.randomUUID()];
for (const id of ids) {
  await db.exec(`
    insert into auth.users(id) values ('${id}');
    insert into patients(id,auth_user_id,site_id,member_id,full_name,dob,sex)
      values ('${id}','${id}','s','${id}','Fixture','1990-01-01','Other');
    insert into vitals(patient_id,measured_on) values ('${id}', current_date);
    insert into lab_reports(id,patient_id,report_on,lab,title) values ('${id}','${id}',current_date,'Test','Test');
    insert into lab_results(report_id,patient_id,test_key,name,unit,value) values ('${id}','${id}','test','Test','unit',1);
    insert into claims(patient_id,claim_no,filed_on,provider,description,claimed,status)
      values ('${id}','${id}',current_date,'Test','Test',5,'review');
    insert into risk_scores(patient_id,model_version,as_of,score,level) values ('${id}',1,current_date,0.1,'Low');
    insert into support_tickets(patient_id,reason) values ('${id}','Test');`);
}
let leaks = 0;
for (const table of ["patients","vitals","lab_reports","lab_results","claims","risk_scores","support_tickets"]) {
  const col = table === "patients" ? "id" : "patient_id";
  const seen = new Set();
  for (const id of ids) {
    await db.exec(`reset role; set role authenticated; set request.jwt.claim.sub = '${id}'`);
    const {rows} = await db.query(`select id, ${col} as owner from ${table}`);
    if (!rows.some(r => r.owner === id)) throw Error("Missing fixture");
    for (const row of rows) {
      if (row.owner !== id || seen.has(row.id)) leaks++;
      seen.add(row.id);
    }
  }
  await db.exec("reset role; set role anon; set request.jwt.claim.sub = ''");
  try { leaks += (await db.query("select * from "+table)).rows.length; }
  catch (e) { if (e.code !== "42501") throw e; }
}
for (const role of ["authenticated", "anon", "service_role"]) {
  await db.exec("reset role; set role " + role);
  for (const query of ["select metrics from fl_models", "select auc from fl_rounds"]) {
    try {
      await db.query(query);
      if (role !== "service_role") throw Error("Member can read backend metrics");
    } catch (err) {
      if (role === "service_role" || err.code !== "42501") throw err;
    }
  }
}
console.log(leaks);
await db.close();
