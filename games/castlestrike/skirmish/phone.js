// The two phone layouts. phone.css repeats these queries.
const query=text=>typeof matchMedia==='function'?matchMedia(text):{matches:false};
const tall=query('(max-width:700px) and (orientation:portrait)');
const wide=query('(max-height:500px) and (min-width:560px) and (orientation:landscape)');
export const phoneShape=()=>tall.matches?'tall':wide.matches?'wide':'';

// A fingertip hides what is under it, so a dragged troop rides above it. The
// lift grows with the drag: a plain tap still lands exactly where it was made.
export const LIFT=44;
export const fingerLift=travel=>Math.max(0,Math.min(LIFT,(travel-8)*1.1));
