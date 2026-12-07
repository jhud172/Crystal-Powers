import { createBrowserRouter, RouterProvider } from "react-router-dom";
import App from "./App";
import { NavigationProtection } from "./NavigationProtection";
import { preserveNativeFragmentHistory } from "./nativeFragmentHistory";
import { EnquiryProvider } from "../features/contact/EnquiryContext";

const fragmentHistory = preserveNativeFragmentHistory();
const router = createBrowserRouter([{
  path: "*",
  element: <EnquiryProvider><NavigationProtection><App /></NavigationProtection></EnquiryProvider>,
}]);
fragmentHistory.connect(router);

export default function BrowserSite() {
  return <RouterProvider router={router} />;
}
