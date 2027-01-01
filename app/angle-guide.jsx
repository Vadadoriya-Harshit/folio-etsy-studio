import s from "./spin.module.css";

const views = ["Front", "Front angle", "Side", "Back angle", "Back", "Back angle", "Other side", "Front angle"];

export default function AngleGuide({ count }) {
  const guide = <>
    <p>Keep the camera still. Turn the jewellery 45° between shots, always in the same direction.</p>
    <ol className={s.samples} aria-label="Example ring in capture order">
      {views.map((view,i) => {
        const number = String(i+1).padStart(2,"0");
        return <li key={i}>
          <div className={s.shot} role="img" aria-label={view + " at " + i*45 + " degrees"}
            style={{backgroundPosition: (i%4)*100/3 + "% " + (i<4 ? 0 : 100) + "%"}}/>
          <div><span>{number}</span><b>{i*45}°</b></div>
          <small>{view}</small>
        </li>;
      })}
    </ol>
    <small>Save as 01.jpg through 08.jpg. Stop at 315° so you don’t repeat the front. Upload all eight together.</small>
    {count > 0 && <small role="status">{count < 8
      ? count + " photos loaded. Full-turn mode needs at least 8 evenly spaced views."
      : count + " photos loaded. Check that each step is about " + Number((360/count).toFixed(1)) + "° and the order matches the turn."}</small>}
  </>;
  return count ? <details className={s.guide}>
    <summary>Photo angle guide · 8 examples</summary>{guide}
  </details> : <section className={s.guide}>
    <h2>How to shoot a full turn</h2>{guide}
  </section>;
}
