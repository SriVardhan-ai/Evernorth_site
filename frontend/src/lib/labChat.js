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
