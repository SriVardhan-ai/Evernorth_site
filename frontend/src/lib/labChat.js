const names = { hba1c:"HbA1c", glucose:"Blood glucose", chol:"Total cholesterol", ldl:"LDL cholesterol", hdl:"HDL cholesterol", tg:"Triglycerides", creat:"Creatinine", hb:"Hemoglobin", vitd:"Vitamin D" };

export function labRows(text = "") {
  const rows = [];
  for (const line of text.split("\n")) {
    const m = line.match(/^([\w-]+): (.+?) \((above range|below range|within range|range incomplete)(?:, (increased|decreased|unchanged))?\) \[\1, (\d{4}-\d{2}-\d{2})\]$/);
    if (!m) return [];
    const [,key,value,status,trend,date] = m;
    rows.push({name:names[key] || key, value,status,trend,date});
  }
  return rows;
}

export function simplify(rows) {
  const labels = {"above range":"Above the listed range","below range":"Below the listed range","within range":"Inside the listed range","range incomplete":"No complete range listed"};
  return ["Your report from " + rows[0].date, ...Object.entries(labels).flatMap(([key,label]) => {
    const tests = rows.filter(r => r.status === key).map(r => r.name);
    return tests.length ? [label + ": " + tests.join(", ") + "."] : [];
  })].join("\n");
}
