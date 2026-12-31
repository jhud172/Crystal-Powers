import { useRef, useState } from "react";
import rotas from "./staffPlans.json";
import "../styles/pages/staff-demo.css";

const names = ["James Hudson", "Tom H.", "Megan B.", "Eliot R.", "Owen H."];
const pounds = new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" });

function Wren() {
  return <svg className="wren" viewBox="0 0 104 80" fill="currentColor" aria-hidden="true">
    <path d="M5 7l25 23Q50 15 61 25Q74 4 88 23l14 5-14 3Q82 67 51 60L39 71h-5l11-13Q25 54 20 37L3 18l20 12Z"/>
    <g fill="none" stroke="#143d33" strokeWidth="2.4" strokeLinecap="round">
      <path d="M27 35q26-13 39 2-18 17-39-2M37 36l18 3M42 49q24 10 35-14"/>
      <circle cx="79" cy="23" r="1.5"/>
    </g>
    <path d="M23 70h58v2H23zm30-12h4l7 13h-4z"/>
  </svg>;
}

export default function StaffDemo() {
  const sidebar = useRef<HTMLDialogElement>(null);
  const [selected, select] = useState(0);
  const { role, ratePence, plans } = rotas[selected];
  return (
    <main className="staff-demo">
      <div className="taproom">
        <div className="pub-bar">
          <a href="/">Crystal Powers</a>
          <span className="pub-preview">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="M2 12Q12 -3 22 12Q12 27 2 12Z" />
              <circle cx="12" cy="12" r="3" />
            </svg>
            Preview
          </span>
        </div>
        <header><Wren /><h1>The Copper Wren</h1><p>Rotas & wage estimates · 2026</p></header>
        <div className="rota-book">
          <button type="button" className="pub-switch" aria-haspopup="dialog" aria-controls="staff-list"
            onClick={() => sidebar.current?.showModal()}>
            <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
              <path d="M2 4h16M2 10h16M2 16h16" stroke="currentColor" strokeWidth="2" />
            </svg>
            Staff
          </button>
          <dialog id="staff-list" ref={sidebar} aria-labelledby="staff-heading" className="pub-team"
            onClick={event => {
              if (event.target === event.currentTarget && event.clientX >= event.currentTarget.getBoundingClientRect().right) {
                sidebar.current?.close();
              }
            }}>
            <div className="pub-drawer-heading">
              <h2 id="staff-heading">Staff profiles</h2>
              <button type="button" aria-label="Close staff profiles" onClick={() => sidebar.current?.close()}>×</button>
            </div>
            {rotas.map((rota, i) => (
              <button key={rota.role} type="button" aria-pressed={i === selected} onClick={() => {
                select(i);
                sidebar.current?.close();
              }}>
                <b aria-hidden="true">{names[i].split(" ").map(part => part[0]).join("")}</b>
                <span>{names[i]}<small>{i === 0 ? "Main account" : rota.role}</small></span>
              </button>
            ))}
          </dialog>
          <section className="pub-ledger" aria-live="polite" aria-label="Selected rota">
            <p>{role} · {pounds.format(ratePence / 100)} per hour</p>
            <h2>{names[selected]}</h2>
            <p>Fictional shifts and estimated gross pay. Open a monthly rota for the weekly breakdown.</p>
            <ul>
              {plans.map(({ month, shifts, hours, breakHours, file }) => {
                const url = "/demo/staff-portal/" + file;
                return <li key={file}>
                  <div><strong>{month}</strong><small>{shifts} shifts · {hours} paid hrs</small><small>{breakHours * 60} min unpaid breaks</small></div>
                  <b><small>Est. gross</small>{pounds.format(hours * ratePence / 100)}</b>
                  <div className="pub-links">
                    <a href={url} target="_blank" rel="noopener" aria-label={`View ${month} PDF in a new tab`}>View</a>
                    <a href={url} download aria-label={`Download ${month} PDF`}>Download</a>
                  </div>
                </li>;
              })}
            </ul>
          </section>
        </div>
      </div>
    </main>
  );
}
