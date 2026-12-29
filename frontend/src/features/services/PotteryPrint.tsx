import { useId } from "react";

/** Original still life for the fictional Linn studio, tinted by the chosen palette. */
export function PotteryPrint() {
  const id = useId();
  return <svg viewBox="0 0 480 400" className="pottery-print" aria-hidden="true" focusable="false">
    <defs>
      <path id={id + "-vase"} d="M226 98q32 8 63 0l2 43c1 22 46 27 50 66q5 49-28 102-53 14-110 0-35-71-24-112c8-30 44-33 45-57Z" />
      <linearGradient id={id + "-glaze"}>
        <stop stopColor="#fff" stopOpacity=".12" />
        <stop offset=".2" stopColor="#fff" stopOpacity=".4" />
        <stop offset=".5" stopColor="#fff" stopOpacity="0" />
        <stop offset="1" stopColor="#1c0d0d" stopOpacity=".5" />
      </linearGradient>
      <pattern id={id + "-rake"} width="10" height="10" patternUnits="userSpaceOnUse">
        <path d="M0 0v10" stroke="var(--print-ink)" strokeOpacity=".22" strokeWidth="3" />
      </pattern>
    </defs>
    <circle cx="306" cy="171" r="146" fill="var(--print-sun)" />
    <path fill="var(--print-ink)" opacity=".13" d="M-1500-300H379L-220 580h-1280ZM970-600L281 400h1689V-600Z" />
    <path fill="var(--print-base)" d="M-600 280h1680v650H-600z" />
    <g className="pottery-side">
      <ellipse cx="-140" cy="320" rx="128" ry="14" fill="var(--print-ink)" opacity=".22" />
      <path fill="var(--print-paper)" d="M-162 80h36v56q127 96 56 177-73 20-146 0-68-93 54-177Z" />
      <path fill="none" stroke="var(--print-clay)" strokeWidth="12" d="M-233 231q80 27 177 0m-181 26q80 27 187 0" />
      <ellipse cx="-144" cy="80" rx="18" ry="3" fill="var(--print-ink)" />
      <ellipse cx="626" cy="345" rx="119" ry="14" fill="var(--print-ink)" opacity=".25" />
      <path d="M550 222H711Q711 339 627 340T550 222Z" fill="var(--print-paper)" />
      <path fill="var(--print-clay)" d="M549 220h162l-6 50q-61-25-91 10t-62-19Z" />
      <ellipse cx="630" cy="220" rx="81" ry="9" fill="var(--print-ink)" />
    </g>
    <g fill="var(--print-ink)" opacity=".32">
      <ellipse cx="295" cy="311" rx="148" ry="13" />
      <ellipse cx="150" cy="344" rx="116" ry="15" />
      <ellipse cx="342" cy="361" rx="88" ry="10" />
    </g>
    <g fill="none" stroke="var(--print-ink)" strokeWidth="3">
      <path d="M261 108Q220 51 154 46M256 99Q265 50 320 13" />
      <path fill="var(--print-ink)" d="M206 59q-30-5-36-34 21 5 36 34M216 62q-30 15-48 1 28-8 48-1M285 45q9-22 5-34-16 17-5 34M274 59q8-23 43-18-11 17-43 18" />
    </g>
    <path fill="var(--print-clay)" fillRule="evenodd" d="M295 155C400 98 435 253 317 253l-4-27C393 231 373 137 307 180Z" />
    <use href={"#" + id + "-vase"} fill="var(--print-clay)" />
    <ellipse cx="257" cy="98" rx="32" ry="5" fill="var(--print-ink)" />
    <path d="M184 186q85 18 149-3m-154 14q79 19 160-4m-160 16q84 21 161-5" fill="none" stroke="var(--print-paper)" strokeWidth="4" />
    <use href={"#" + id + "-vase"} fill={"url(#" + id + "-glaze)"} />
    <path fill="var(--print-paper)" d="M60 225h157l-13 115q-65 15-129 0Z" />
    <path d="M60 225q86 22 157 0l-13 115q-65 15-129 0Z" fill={"url(#" + id + "-rake)"} />
    <ellipse cx="138" cy="225" rx="79" ry="10" fill="var(--print-ink)" />
    <path d="M251 282q138 15 183 0-4 54-68 63v14q-27 7-54 0v-14q-57-14-61-63Z" fill="var(--print-ink)" />
    <ellipse cx="342" cy="282" rx="92" ry="9" fill="var(--print-clay)" />
    <path d="M253 296q90 14 178 0" stroke="var(--print-paper)" fill="none" strokeWidth="3" />
  </svg>;
}
