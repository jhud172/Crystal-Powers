/** Decorative print for the fictional studio. No customer images or remote assets. */
export function DaylightPrint() {
  return <svg className="daylight-print" viewBox="0 0 384 248" aria-hidden="true" focusable="false">
    <rect width="384" height="248" fill="#ffdca1" />
    <circle cx="238" cy="106" r="77" fill="#fff7dc" />
    <path d="M0 112Q86 49 172 132T384 93V248H0Z" fill="#eb8057" />
    <path d="M0 183Q114 195 191 145T384 79V248H0Z" fill="#656aca" />
    <path d="M0 122Q80 99 184 176T384 146V248H0Z" fill="#222969" />
    <g fill="none" stroke="#fff8de" strokeWidth="1.4">
      <circle cx="192" cy="124" r="92" />
      <path d="M21 47V21H47M337 21H363V47M21 201V227H47M337 227H363V201" />
      <path d="M192 113V135M181 124H203" strokeWidth="2.5" />
    </g>
  </svg>;
}
