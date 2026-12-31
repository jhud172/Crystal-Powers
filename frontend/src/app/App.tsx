import { PrivacyPublication } from "../features/privacy/PrivacyPublication";
import { lazy, Suspense } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { Layout } from "./Layout";
import { About } from "../routes/About";
import { Accessibility } from "../routes/Accessibility";
import { Contact } from "../routes/Contact";
import { Home } from "../routes/Home";
import { NotFound } from "../routes/NotFound";
import { Portfolio } from "../routes/Portfolio";
import { PortfolioProject } from "../routes/PortfolioProject";
import { Support } from "../routes/Support";
import { Services } from "../routes/Services";

const BookingExample = lazy(() => import("../routes/BookingExample"));
const SystemExample = lazy(() => import("../routes/SystemExample"));
const ServiceDetail = lazy(() => import("../routes/ServiceDetail"));
const Privacy=lazy(()=>import("../routes/Privacy").then(module=>({default:module.Privacy})));
const BirthdayMission = lazy(() => import("../routes/BirthdayMission"));
const Admin = lazy(() => import("../routes/Admin"));
const TeamEntry = lazy(() => import("../features/team/TeamEntry"));
const ClientEntry = lazy(() => import("../features/client/ClientEntry"));
const DocksReports = lazy(() => import("../routes/DocksReports"));
const DocksTerms = lazy(() => import("../routes/DocksTerms"));
const Docks = lazy(() => import("../routes/Docks"));
const DocksSupport = lazy(() => import("../routes/DocksSupport"));

const StaffDemo = lazy(() => import("../routes/StaffDemo"));

export default function App() {
  const location = useLocation();

  if (location.pathname.replace(/\/+$/, "") === "/birthday/mission-vi") {
    return (
      <Suspense fallback={<div className="birthday-route-loading" role="status">Loading Mission VI status…</div>}>
        <BirthdayMission />
      </Suspense>
    );
  }

  if (location.pathname.replace(/\/+$/, "") === "/demo/staff-portal") {
    return <Suspense fallback={<div role="status">Opening staff portal…</div>}><StaffDemo /></Suspense>;
  }

  const privateLayout = /^\/(admin|team|client|account)(\/|$)|^\/docks\/reports(\/|$)/.test(location.pathname);
  const productDashboard = /^\/(?:account\/dashboard|docks\/reports)(?:\/|$)/.test(location.pathname);
  return (
    <PrivacyPublication enabled={!privateLayout || productDashboard}><Layout owner={privateLayout}>
      <Routes>
        <Route path="/client/*" element={<Suspense fallback={<div className="studio-section" role="status">Opening your client workspace…</div>}><ClientEntry /></Suspense>} />
        <Route path="/team/*" element={<Suspense fallback={<div className="studio-section" role="status">Opening the team workspace…</div>}><TeamEntry /></Suspense>} />
        <Route path="/admin/*" element={<Suspense fallback={<div className="studio-section" role="status">Opening the owner studio…</div>}><Admin /></Suspense>} />
        <Route path="/account/dashboard/:product?" element={<Suspense fallback={<div className="studio-section" role="status">Opening your dashboard…</div>}><DocksReports /></Suspense>} />
        <Route path="/projects/docks" element={<Suspense fallback={<div className="studio-section" role="status">Opening Crystal Docks…</div>}><Docks /></Suspense>} />
        <Route path="/projects/docks/terms" element={<Suspense fallback={<div className="studio-section" role="status">Opening Crystal Docks terms…</div>}><DocksTerms /></Suspense>} />
        <Route path="/docks/reports" element={<Navigate replace to={{ pathname: "/account/dashboard/docks", search: location.search, hash: location.hash }} />} />
        <Route path="/docks" element={<Suspense fallback={<div className="studio-section" role="status">Opening Crystal Docks…</div>}><Docks /></Suspense>} />
        <Route path="/docks/support" element={<Suspense fallback={<div className="studio-section" role="status">Opening Crystal Docks support…</div>}><DocksSupport /></Suspense>} />
        <Route path="/" element={<Home />} />
        <Route path="/home" element={<Navigate to="/" replace />} />
        <Route path="/about" element={<About />} />
        <Route path="/privacy" element={<Suspense fallback={<div className="studio-section" role="status">Loading privacy information…</div>}><Privacy/></Suspense>}/>
        <Route path="/accessibility" element={<Accessibility />} />
        <Route path="/services" element={<Services />} />
        <Route path="/services/websites" element={<Suspense fallback={<div className="studio-section" role="status">Loading service…</div>}><ServiceDetail kind="website" /></Suspense>} />
        <Route path="/services/apps" element={<Suspense fallback={<div className="studio-section" role="status">Loading service…</div>}><ServiceDetail kind="app" /></Suspense>} />
        <Route path="/services/systems" element={<Suspense fallback={<div className="studio-section" role="status">Loading service…</div>}><ServiceDetail kind="system" /></Suspense>} />
        <Route path="/examples/booking" element={<Suspense fallback={<div className="studio-section" role="status">Loading example…</div>}><BookingExample /></Suspense>} />
        <Route path="/examples/workflow" element={<Suspense fallback={<div className="studio-section" role="status">Loading example…</div>}><SystemExample /></Suspense>} />
        <Route path="/portfolio" element={<Portfolio />} />
        <Route path="/portfolio/:slug" element={<PortfolioProject />} />
        <Route path="/support" element={<Support />} />
        <Route path="/contact" element={<Contact />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Layout></PrivacyPublication>
  );
}
