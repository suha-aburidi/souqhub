const service = require("../services/merchantOrders");
const statuses = ["pending","paid","fulfilled","shipped","delivered","cancelled","refunded"];
const next = {pending:"cancelled",paid:"fulfilled",fulfilled:"shipped",shipped:"delivered"};

function dateOk(value) {
  if (!/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value) || value === "9999-12-31") return false;
  const date = new Date(value+"T00:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0,10) === value;
}

function merchantOrders(action) {
  return async (req,res) => {
    const invalid = () => res.status(400).json({error:"Invalid order parameters"});
    const allowed = action === "list" ? ["page","limit","status","from","to","q","currency"]
      : action === "sales" ? ["from","to","currency"] : [];
    if (Object.entries(req.query).some(([k,v])=>!allowed.includes(k) || typeof v !== "string")) return invalid();
    const {page="1",limit="20",q="",status,from,to,currency} = req.query;
    if (!/^[1-9]\d*$/.test(page) || Number(page)>1000000 ||
        !/^[1-9]\d*$/.test(limit) || Number(limit)>100 || q.length>100 ||
        (status !== undefined && !statuses.includes(status)) ||
        (from !== undefined && !dateOk(from)) || (to !== undefined && !dateOk(to)) ||
        (from && to && from>to) || (currency !== undefined && !/^[A-Z]{3}$/.test(currency))) return invalid();
    const {id} = req.params;
    if (id !== undefined && (!/^[1-9]\d{0,19}$/.test(id) || BigInt(id)>18446744073709551615n)) return invalid();
    try {
      let result;
      if (action === "list") {
        result = await service.listOrders(req.auth,{page:Number(page),limit:Number(limit),q:q.trim(),status,from,to,currency});
      } else if (action === "dashboard") {
        result = await service.dashboard(req.auth);
      } else if (action === "sales") {
        result = await service.sales(req.auth,{from,to,currency});
      } else if (action === "details") {
        result = await service.orderDetails(req.auth,id);
      } else {
        const body = req.body;
        if (!body || Object.keys(body).length !== 2 || typeof body.expected_status !== "string" ||
            !Object.hasOwn(next,body.expected_status) || next[body.expected_status] !== body.status) return invalid();
        result = await service.changeStatus(req.auth,id,body.expected_status,body.status);
      }
      if (!result) return res.status(404).json({error:"Order or store not found"});
      if (result.conflict) return res.status(409).json({error:"Order changed. Refresh before retrying."});
      return res.json(result);
    } catch (err) {
      console.error("Merchant orders request failed",err.code);
      return res.status(500).json({error:"Unable to process order request"});
    }
  };
}

module.exports = { merchantOrders };
