// Orders a player may send in an online battle, with the fields each accepts.
// The ranked arena and the friend-match host share this list. Add every new
// player order here, or it will only work offline. Ally requests stay out:
// they are limited to battles with a single human.
export const ONLINE_ORDERS = {
  tactic:['slot','id','group'],
  learn:['tier','choice','id'], reward:['id'],
  duel:['action','x','z'],
  hire:['job'], assign:['job'], industry:['job'], house:[], mine:[], keep:[], refundPeasant:[], dismissPeasant:['count'],
  recruit:['id','slot','point','siegeKit'], move:['slot','to','point'], sell:['slot'], upgrade:['slot','branch'],
  skill:['id'], forge:['tech'], tradition:['id'], hero:['id'], talent:['id','branch','capstone'], formation:['id'],
  fortify:['id'], refit:['slot','id'],
};
export const TEXT_FIELDS = ['id','job','tech','siegeKit'];
