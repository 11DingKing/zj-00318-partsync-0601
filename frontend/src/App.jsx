import { useState } from "react";
import {
  Routes,
  Route,
  Navigate,
  useNavigate,
  useLocation,
} from "react-router-dom";
import FactoryDashboard from "./pages/FactoryDashboard.jsx";
import FactoryRequirements from "./pages/FactoryRequirements.jsx";
import FactoryRequirementDetail from "./pages/FactoryRequirementDetail.jsx";
import FactorySupplierRanking from "./pages/FactorySupplierRanking.jsx";
import SupplierDashboard from "./pages/SupplierDashboard.jsx";
import SupplierRequirements from "./pages/SupplierRequirements.jsx";
import SupplierOrders from "./pages/SupplierOrders.jsx";
import SupplierEvaluations from "./pages/SupplierEvaluations.jsx";

function App() {
  const [role, setRole] = useState("factory");
  const navigate = useNavigate();
  const location = useLocation();

  const handleRoleChange = (newRole) => {
    setRole(newRole);
    if (newRole === "factory") {
      navigate("/factory");
    } else {
      navigate("/supplier");
    }
  };

  return (
    <div className="app">
      <header className="header">
        <h1>⚙️ 工业零部件供需对接平台</h1>
        <div className="header-tabs">
          <button
            className={`header-tab ${role === "factory" ? "active" : ""}`}
            onClick={() => handleRoleChange("factory")}
          >
            🏭 整机厂
          </button>
          <button
            className={`header-tab ${role === "supplier" ? "active" : ""}`}
            onClick={() => handleRoleChange("supplier")}
          >
            🏢 供应商
          </button>
        </div>
      </header>
      <main className="main">
        <Routes>
          <Route path="/" element={<Navigate to="/factory" replace />} />
          <Route path="/factory" element={<FactoryDashboard />} />
          <Route
            path="/factory/requirements"
            element={<FactoryRequirements />}
          />
          <Route
            path="/factory/requirements/:id"
            element={<FactoryRequirementDetail />}
          />
          <Route
            path="/factory/suppliers"
            element={<FactorySupplierRanking />}
          />
          <Route path="/supplier" element={<SupplierDashboard />} />
          <Route
            path="/supplier/requirements"
            element={<SupplierRequirements />}
          />
          <Route path="/supplier/orders" element={<SupplierOrders />} />
          <Route
            path="/supplier/evaluations"
            element={<SupplierEvaluations />}
          />
        </Routes>
      </main>
    </div>
  );
}

export default App;
