import { skinById } from "./data.js";
import { grant, record } from "./economy.js";
export class SimulatedTrade {
  constructor(state, offered, requested) {
    this.state = state;
    this.offered = offered;
    this.requested = requested;
    this.phase = "invite";
  }
  accept() {
    if (this.phase !== "invite") throw Error("Invitation is no longer active.");
    this.phase = "select";
  }
  select(id) {
    if (this.phase !== "select") throw Error("Trade items are locked.");
    this.offered = id;
  }
  lock() {
    if (this.phase !== "select") throw Error("Trade is not editable.");
    this.validate();
    this.phase = "locked";
  }
  validate() {
    if (
      !this.state.owned.includes(this.offered) ||
      !skinById(this.requested) ||
      skinById(this.offered)?.rarity === "Unobtainable" ||
      skinById(this.requested)?.rarity === "Unobtainable"
    )
      throw Error("Invalid or protected item.");
  }
  confirm() {
    if (this.phase !== "locked")
      throw Error("Lock the trade before confirming.");
    this.validate();
    const s = this.state,
      id = this.offered;
    if (s.duplicates[id] > 0) s.duplicates[id]--;
    else {
      s.owned = s.owned.filter((x) => x !== id);
      for (const w of Object.keys(s.equipped))
        if (s.equipped[w] === id) delete s.equipped[w];
    }
    grant(s, skinById(this.requested));
    const entry = {
      text: `SIMULATED · ${skinById(id).name} → ${skinById(this.requested).name}`,
      time: Date.now(),
    };
    s.tradeHistory.push(entry);
    s.tradeHistory = s.tradeHistory.slice(-100);
    record(s, entry.text, "trade");
    this.phase = "complete";
  }
  cancel() {
    if (this.phase !== "complete") this.phase = "cancelled";
  }
}
