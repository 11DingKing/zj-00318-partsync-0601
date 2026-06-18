import { useState } from "react";
import {
  Routes,
  Route,
  Navigate,
  useNavigate,
  useLocation,
  Link,
} from "react-router-dom";
import FactoryDashboard from "./pages/FactoryDashboard.jsx";
import FactoryRequirements from "./pages/FactoryRequirements.jsx";
import FactoryRequirementDetail from "./pages/FactoryRequirementDetail.jsx";
import FactorySupplierRanking from "./pages/FactorySupplierRanking.jsx";
import FactorySettlements from "./pages/FactorySettlements.jsx";
import FactorySettlementDetail from "./pages/FactorySettlementDetail.jsx";
import SupplierDashboard from "./pages/SupplierDashboard.jsx";
import SupplierRequirements from "./pages/SupplierRequirements.jsx";
import SupplierOrders from "./pages/SupplierOrders.jsx";
import SupplierEvaluations from "./pages/SupplierEvaluations.jsx";
import SupplierSettlements from "./pages/SupplierSettlements.jsx";
import SupplierSettlementDetail from "./pages/SupplierSettlementDetail.jsx";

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

  const factoryNav = [
    { path: "/factory", label: "工作台", icon: "📊" },
    { path: "/factory/requirements", label: "采购需求", icon: "📋" },
    { path: "/factory/settlements", label: "对账结算", icon: "💰" },
    { path: "/factory/suppliers", label: "供应商榜", icon: "🏆" },
  ];

  const supplierNav = [
    { path: "/supplier", label: "工作台", icon: "📊" },
    { path: "/supplier/requirements", label: "报价需求", icon: "📋" },
    { path: "/supplier/orders", label: "我的订单", icon: "📦" },
    { path: "/supplier/settlements", label: "对账结算", icon: "💰" },
    { path: "/supplier/evaluations", label: "履约评价", icon: "⭐" },
  ];

  const navItems = role === "factory" ? factoryNav : supplierNav;
  const isNavActive = (path) => {
    if (path === "/factory" || path === "/supplier") {
      return location.pathname === path;
    }
    return location.pathname.startsWith(path);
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
      <div className="layout-body">
        <aside className="sidebar">
          <nav>
            {navItems.map((item) => (
              <Link
                key={item.path}
                to={item.path}
                className={`sidebar-item ${isNavActive(item.path) ? "active" : ""}`}
              >
                <span className="sidebar-icon">{item.icon}</span>
                <span>{item.label}</span>
              </Link>
            ))}
          </nav>
        </aside>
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
            <Route
              path="/factory/settlements"
              element={<FactorySettlements />}
            />
            <Route
              path="/factory/settlements/:id"
              element={<FactorySettlementDetail />}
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
            <Route
              path="/supplier/settlements"
              element={<SupplierSettlements />}
            />
            <Route
              path="/supplier/settlements/:id"
              element={<SupplierSettlementDetail />}
            />
          </Routes>
        </main>
      </div>
    </div>
  );
}

export default App;
