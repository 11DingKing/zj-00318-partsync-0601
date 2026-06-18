const API_BASE = "/api";

async function request(url, options = {}) {
  const res = await fetch(`${API_BASE}${url}`, {
    headers: {
      "Content-Type": "application/json",
      ...options.headers,
    },
    ...options,
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  return res.json();
}

export const api = {
  getRequirements: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/requirements${qs ? "?" + qs : ""}`);
  },
  getRequirementDetail: (id) => request(`/requirements/${id}`),
  createRequirement: (data) =>
    request("/requirements", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  getFactories: () => request("/factories"),
  getSuppliers: () => request("/suppliers"),
  getQuotations: (requirementId) =>
    request(`/requirements/${requirementId}/quotations`),
  createQuotation: (requirementId, data) =>
    request(`/requirements/${requirementId}/quotations`, {
      method: "POST",
      body: JSON.stringify(data),
    }),
  acceptQuotation: (id) =>
    request(`/quotations/${id}/accept`, { method: "POST" }),
  startProduction: (id) =>
    request(`/quotations/${id}/start-production`, { method: "POST" }),
  getSupplierQuotations: (supplierId, status) => {
    const qs = status ? `?status=${status}` : "";
    return request(`/suppliers/${supplierId}/quotations${qs}`);
  },
  getShipments: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/shipments${qs ? "?" + qs : ""}`);
  },
  createShipment: (data) =>
    request("/shipments", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  receiveShipment: (id, data) =>
    request(`/shipments/${id}/receive`, {
      method: "POST",
      body: JSON.stringify(data),
    }),
  getInspections: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/inspections${qs ? "?" + qs : ""}`);
  },
  createInspection: (data) =>
    request("/inspections", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  getFactoryDashboard: (factoryId = 1) =>
    request(`/dashboard/factory?factory_id=${factoryId}`),
  getSupplierDashboard: (supplierId = 1) =>
    request(`/dashboard/supplier?supplier_id=${supplierId}`),
  getSupplierRanking: (limit = 10) =>
    request(`/suppliers/ranking?limit=${limit}`),
  getSupplierDetail: (id) => request(`/suppliers/${id}`),
  getSupplierEvaluations: (supplierId, page = 1, pageSize = 10) =>
    request(
      `/suppliers/${supplierId}/evaluations?page=${page}&pageSize=${pageSize}`,
    ),
  createEvaluation: (data) =>
    request("/evaluations", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  getEvaluations: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/evaluations${qs ? "?" + qs : ""}`);
  },
  getRequirementEvaluations: (requirementId) =>
    request(`/requirements/${requirementId}/evaluation`),

  getReadySettlements: (factoryId) =>
    request(`/settlements/ready${factoryId ? "?factory_id=" + factoryId : ""}`),
  getSettlements: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/settlements${qs ? "?" + qs : ""}`);
  },
  getSettlementDetail: (id) => request(`/settlements/${id}`),
  generateSettlement: (data) =>
    request("/settlements/generate", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  factoryConfirmSettlement: (id, remark = "") =>
    request(`/settlements/${id}/factory-confirm`, {
      method: "POST",
      body: JSON.stringify({ remark }),
    }),
  supplierConfirmSettlement: (id, remark = "") =>
    request(`/settlements/${id}/supplier-confirm`, {
      method: "POST",
      body: JSON.stringify({ remark }),
    }),
  disputeSettlement: (id, reason, operator = "supplier") =>
    request(`/settlements/${id}/dispute`, {
      method: "POST",
      body: JSON.stringify({ reason, operator }),
    }),
  resolveDisputeSettlement: (id, remark = "", operator = "factory") =>
    request(`/settlements/${id}/resolve-dispute`, {
      method: "POST",
      body: JSON.stringify({ remark, operator }),
    }),
  invoiceSettlement: (id, data) =>
    request(`/settlements/${id}/invoice`, {
      method: "POST",
      body: JSON.stringify(data),
    }),
  paymentSettlement: (id, data) =>
    request(`/settlements/${id}/payment`, {
      method: "POST",
      body: JSON.stringify(data),
    }),
  getSettlementStats: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/settlements/stats/supplier-monthly${qs ? "?" + qs : ""}`);
  },
};
