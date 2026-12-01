import { lib, searchLocal, states } from "./load";
const [, , st, ...q] = process.argv;
const query = q.join(" ");
const juris = [st, "US-FED"].filter((j) => states.includes(j));
console.log(states.join(" "));
searchLocal(lib, query, juris).slice(0, 6).forEach((e, i) => console.log(i + 1, e.current.citation, "—", e.current.title.slice(0, 80)));
