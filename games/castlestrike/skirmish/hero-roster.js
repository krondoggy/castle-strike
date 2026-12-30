// A commander may lead up to three heroes under the Direct Strike rules. The
// first keeps its level, spells and talents on the leader itself, as every
// older save does. The others are small records with the same fields in
// leader.heroes, so rules that read one hero accept either.
export const heroesOf=l=>l?.heroChoice?l.heroes?[l,...l.heroes]:[l]:[];
export const heroBearer=(l,id)=>heroesOf(l).find(h=>h.heroChoice===id);
