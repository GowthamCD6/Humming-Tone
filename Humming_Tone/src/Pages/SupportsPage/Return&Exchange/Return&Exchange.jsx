import React, { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import UserFooter from "../../../components/User-Footer-Card/UserFooter";
import AssignmentReturnOutlinedIcon from "@mui/icons-material/AssignmentReturnOutlined";
import SyncAltOutlinedIcon from "@mui/icons-material/SyncAltOutlined";
import LocalShippingOutlinedIcon from "@mui/icons-material/LocalShippingOutlined";
import AccountBalanceWalletOutlinedIcon from "@mui/icons-material/AccountBalanceWalletOutlined";
import CheckCircleOutlineOutlinedIcon from "@mui/icons-material/CheckCircleOutlineOutlined";
import HighlightOffOutlinedIcon from "@mui/icons-material/HighlightOffOutlined";
import HelpOutlineOutlinedIcon from "@mui/icons-material/HelpOutlineOutlined";
import WhatsAppIcon from "@mui/icons-material/WhatsApp";
import EmailOutlinedIcon from "@mui/icons-material/EmailOutlined";
import SearchIcon from "@mui/icons-material/Search";
import VerifiedUserOutlinedIcon from "@mui/icons-material/VerifiedUserOutlined";
import AccessTimeOutlinedIcon from "@mui/icons-material/AccessTimeOutlined";
import HistoryIcon from "@mui/icons-material/History";
import SeoHead from "../../../seo/SeoHead";
import { webPageSchema, breadcrumbSchema } from "../../../seo/core";
import { getCanonicalSiteUrl, DEFAULT_STORE_INFO } from "../../../seo/seoConfig";
import { API_BASE_URL } from "../../../utils/apiConfig";
import { getSiteContent, fetchSiteContent } from "../../../utils/siteContentStore";
import "./Return&Exchange.css";

const REPLACEMENT_SIZES = ["XS", "S", "M", "L", "XL", "XXL", "XXXL"];

function formatCurrency(val) {
  return `₹${Number(val || 0).toLocaleString("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

function formatDate(dateStr) {
  if (!dateStr) return "—";
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

function buildWhatsappUrl(phoneStr, message) {
  const digits = String(phoneStr || "").replace(/[^\d]/g, "");
  const formatted = digits.length === 10 ? `91${digits}` : digits || "919943724656";
  return `https://wa.me/${formatted}?text=${encodeURIComponent(message)}`;
}

const ReturnExchange = () => {
  const navigate = useNavigate();
  const siteUrl = getCanonicalSiteUrl();

  const [siteData, setSiteData] = useState(() => getSiteContent());
  const [customerUser] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("customerUser")) || null;
    } catch {
      return null;
    }
  });

  // Portal mode & policy filter tabs
  const [portalMode, setPortalMode] = useState("request"); // "request" | "status"
  const [activePolicyTab, setActivePolicyTab] = useState("all");

  // Customer order & return history
  const [customerOrders, setCustomerOrders] = useState([]);
  const [returnHistory, setReturnHistory] = useState([]);

  // Lookup state
  const [lookupOrderNo, setLookupOrderNo] = useState(() => localStorage.getItem("ot_order_number") || "");
  const [lookupContact, setLookupContact] = useState(() => customerUser?.email || localStorage.getItem("ot_contact_value") || "");
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState("");
  const [activeOrder, setActiveOrder] = useState(null);

  // Return / Exchange Request Form state
  const [serviceType, setServiceType] = useState("Return"); // "Return" | "Exchange"
  const [selectedItemId, setSelectedItemId] = useState("");
  const [returnQty, setReturnQty] = useState(1);
  const [exchangeSize, setExchangeSize] = useState("M");
  const [returnReason, setReturnReason] = useState("Size & Fit Issue");
  const [returnNotes, setReturnNotes] = useState("");
  const [submitLoading, setSubmitLoading] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState("");
  const [submitError, setSubmitError] = useState("");

  // Return status ID lookup state
  const [trackReturnId, setTrackReturnId] = useState("");
  const [trackedReturn, setTrackedReturn] = useState(null);
  const [trackReturnError, setTrackReturnError] = useState("");
  const [trackReturnLoading, setTrackReturnLoading] = useState(false);

  // Load dynamic company email/phone
  useEffect(() => {
    fetchSiteContent().then((data) => {
      if (data) setSiteData(data);
    }).catch(() => {});
  }, []);

  const supportEmail = siteData?.footer?.company?.email || DEFAULT_STORE_INFO.email;
  const supportPhone = siteData?.footer?.company?.phone || DEFAULT_STORE_INFO.phone;
  const whatsappHref = buildWhatsappUrl(
    supportPhone,
    "Hello Humming Tone, I need assistance with a Return or Exchange."
  );

  // Load return request history for logged-in customer or given contact
  const loadReturnHistory = useCallback(async (contactOverride = "") => {
    const emailCandidate = contactOverride.includes("@")
      ? contactOverride.trim()
      : customerUser?.email || "";
    const phoneCandidate =
      !emailCandidate && contactOverride ? contactOverride.trim() : customerUser?.phone || "";
    const token = localStorage.getItem("userToken");

    if (!token && !emailCandidate && !phoneCandidate) return;

    try {
      const headers = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;

      const res = await fetch(`${API_BASE_URL}/user/my_return_requests`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          email: emailCandidate || undefined,
          phone: phoneCandidate || undefined,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.success && Array.isArray(data.returns)) {
          setReturnHistory(data.returns);
        }
      }
    } catch (err) {
      console.warn("Could not load return history:", err.message);
    }
  }, [customerUser?.email, customerUser?.phone]);

  useEffect(() => {
    loadReturnHistory();

    const loadMyOrders = async () => {
      if (!customerUser?.email && !customerUser?.id) return;
      try {
        const token = localStorage.getItem("userToken");
        const headers = { "Content-Type": "application/json" };
        if (token) headers["Authorization"] = `Bearer ${token}`;
        const res = await fetch(`${API_BASE_URL}/user/my_orders`, {
          method: "POST",
          headers,
          body: JSON.stringify({
            email: customerUser.email,
            user_id: customerUser.id || undefined,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data.success && Array.isArray(data.orders)) {
            setCustomerOrders(data.orders);
          }
        }
      } catch (err) {
        console.warn("Could not load customer orders:", err.message);
      }
    };
    loadMyOrders();
  }, [customerUser?.email, customerUser?.id, loadReturnHistory]);

  const fetchOrderDetails = async (orderNum, contactVal) => {
    const cleanNum = String(orderNum || "").trim();
    const cleanContact = String(contactVal || "").trim();
    if (!cleanNum) {
      setLookupError("Please enter your Order ID (for example: ORD-...).");
      return;
    }

    setLookupLoading(true);
    setLookupError("");
    setSubmitSuccess("");
    setSubmitError("");

    try {
      const payload = { order_number: cleanNum };
      if (cleanContact.includes("@")) {
        payload.email = cleanContact;
      } else if (cleanContact) {
        payload.phone = cleanContact;
      }

      const res = await fetch(`${API_BASE_URL}/user/track_order`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();

      if (!res.ok || !data.success || !data.order) {
        setActiveOrder(null);
        setLookupError(data.message || "Order not found. Check your Order ID and email/phone.");
        return;
      }

      setActiveOrder(data.order);
      if (Array.isArray(data.order.items) && data.order.items.length > 0) {
        setSelectedItemId(String(data.order.items[0].id || ""));
        setReturnQty(1);
      }
      loadReturnHistory(cleanContact);
    } catch (err) {
      console.error("Order lookup error:", err);
      setLookupError("Unable to reach server. Please try again.");
    } finally {
      setLookupLoading(false);
    }
  };

  const handleOrderLookupSubmit = (e) => {
    e.preventDefault();
    fetchOrderDetails(lookupOrderNo, lookupContact);
  };

  const selectedOrderItem =
    activeOrder?.items?.find((it) => String(it.id) === String(selectedItemId)) ||
    activeOrder?.items?.[0] ||
    null;

  const existingItemReturn =
    selectedOrderItem && activeOrder?.return_requests
      ? activeOrder.return_requests.find(
          (r) =>
            String(r.order_item_id) === String(selectedOrderItem.id) &&
            !["rejected", "cancelled"].includes(String(r.return_status).toLowerCase())
        )
      : null;

  const handleSubmitReturnRequest = async (e) => {
    e.preventDefault();
    if (!activeOrder) return;

    setSubmitLoading(true);
    setSubmitSuccess("");
    setSubmitError("");

    try {
      const token = localStorage.getItem("userToken");
      const headers = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;

      const payload = {
        order_id: activeOrder.id,
        order_number: activeOrder.order_number,
        order_item_id: selectedOrderItem?.id || undefined,
        product_id: selectedOrderItem?.product_id || undefined,
        return_quantity: returnQty,
        return_type: serviceType,
        exchange_size: serviceType === "Exchange" ? exchangeSize : undefined,
        return_reason: returnReason,
        return_description:
          returnNotes.trim() ||
          `${serviceType} requested for ${selectedOrderItem?.product_name || activeOrder.order_number}`,
        email:
          (lookupContact.includes("@") ? lookupContact.trim() : "") ||
          customerUser?.email ||
          activeOrder.customer_email,
        phone:
          (!lookupContact.includes("@") && lookupContact.trim() ? lookupContact.trim() : "") ||
          customerUser?.phone ||
          activeOrder.customer_phone,
      };

      const res = await fetch(`${API_BASE_URL}/user/return_request`, {
        method: "POST",
        headers,
        body: JSON.stringify(payload),
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        setSubmitError(data.error?.message || data.message || "Could not submit your request.");
        return;
      }

      setSubmitSuccess(
        data.message ||
          `Request #${data.return_id} submitted successfully! Our concierge will verify & schedule pickup.`
      );
      setReturnNotes("");
      await fetchOrderDetails(activeOrder.order_number, lookupContact || activeOrder.customer_email);
      await loadReturnHistory(lookupContact || activeOrder.customer_email);
    } catch (err) {
      console.error("Return submission error:", err);
      setSubmitError("Network error while submitting request. Please try again.");
    } finally {
      setSubmitLoading(false);
    }
  };

  const handleTrackReturnStatus = async (e) => {
    e.preventDefault();
    const cleanId = trackReturnId.replace(/[^0-9]/g, "");
    if (!cleanId) {
      setTrackReturnError("Enter a numeric Return Request ID (e.g. 12).");
      return;
    }

    setTrackReturnLoading(true);
    setTrackReturnError("");
    setTrackedReturn(null);

    try {
      const token = localStorage.getItem("userToken");
      const headers = {};
      if (token) headers["Authorization"] = `Bearer ${token}`;

      const params = new URLSearchParams();
      if (lookupContact.includes("@")) {
        params.append("email", lookupContact.trim());
      } else if (lookupContact.trim()) {
        params.append("phone", lookupContact.trim());
      } else if (customerUser?.email) {
        params.append("email", customerUser.email);
      }

      const qs = params.toString() ? `?${params.toString()}` : "";
      const res = await fetch(`${API_BASE_URL}/user/get_return_request_status/${cleanId}${qs}`, {
        headers,
      });
      const data = await res.json();

      if (!res.ok || !data.success || !data.return_request) {
        setTrackReturnError(
          data.error?.message || data.message || "Return request not found or unauthorized."
        );
        return;
      }

      setTrackedReturn(data.return_request);
    } catch (err) {
      console.error("Return status check failed:", err);
      setTrackReturnError("Unable to fetch return request status.");
    } finally {
      setTrackReturnLoading(false);
    }
  };

  const showPolicyCard = (key) => activePolicyTab === "all" || activePolicyTab === key;

  return (
    <div className="support-return-exchange-page">
      <SeoHead
        page={{
          title: "Returns & Exchanges",
          description:
            "Submit a 7-day return or size exchange, track pickup status live, and review Humming Tone's refund policies.",
          path: "/usertab/return_&_exchange",
          jsonLd: [
            webPageSchema({
              name: "Returns & Exchanges | Humming Tone",
              url: `${siteUrl}/usertab/return_&_exchange`,
              websiteUrl: siteUrl,
            }),
            breadcrumbSchema([
              { name: "Home", url: `${siteUrl}/usertab/home` },
              { name: "Returns & Exchanges", url: `${siteUrl}/usertab/return_&_exchange` },
            ]),
          ],
        }}
      />

      {/* Hero Section */}
      <header className="support-return-hero">
        <div className="support-return-hero-content">
          <div className="support-return-hero-badge">
            <VerifiedUserOutlinedIcon style={{ fontSize: "1rem" }} />
            <span>7-Day Doorstep Return &amp; Exchange</span>
          </div>
          <h1>Return &amp; Exchange</h1>
          <p>
            Submit an online refund return or size exchange directly with your Order ID, track live
            approval status, and review our transparent policy guidelines.
          </p>
        </div>
      </header>

      {/* Main Content */}
      <main className="support-return-main">
        <div className="support-return-container">
          {/* Interactive Return & Exchange Portal */}
          <section className="rx-portal-card" aria-label="Return and Exchange Self-Service Portal">
            <div className="rx-portal-header">
              <div>
                <div className="rx-portal-kicker">
                  <AccessTimeOutlinedIcon style={{ fontSize: "0.9rem" }} />
                  <span>Self-Service Portal</span>
                </div>
                <h2 className="rx-portal-title">Manage Returns &amp; Exchanges</h2>
                <p className="rx-portal-subtitle">
                  Look up your delivered order below to schedule pickup or track an existing request.
                </p>
              </div>

              <div className="rx-mode-tabs" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={portalMode === "request"}
                  className={`rx-mode-tab ${portalMode === "request" ? "active" : ""}`}
                  onClick={() => setPortalMode("request")}
                >
                  <AssignmentReturnOutlinedIcon style={{ fontSize: "1rem" }} />
                  <span>New Request</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={portalMode === "status"}
                  className={`rx-mode-tab ${portalMode === "status" ? "active" : ""}`}
                  onClick={() => {
                    setPortalMode("status");
                    loadReturnHistory(lookupContact);
                  }}
                >
                  <HistoryIcon style={{ fontSize: "1rem" }} />
                  <span>Track Status</span>
                  {returnHistory.length > 0 && (
                    <span className="rx-mode-count">{returnHistory.length}</span>
                  )}
                </button>
              </div>
            </div>

            <div className="rx-portal-body">
              {portalMode === "request" ? (
                <>
                  {/* Quick Select Recent Account Orders */}
                  {customerOrders.length > 0 && (
                    <div className="rx-recent-orders">
                      <div className="rx-recent-label">
                        <HistoryIcon style={{ fontSize: "1rem" }} />
                        <span>Your Recent Orders ({customerUser?.email})</span>
                      </div>
                      <div className="rx-recent-grid">
                        {customerOrders.slice(0, 6).map((ord) => (
                          <button
                            key={ord.order_number}
                            type="button"
                            className={`rx-recent-chip ${
                              activeOrder?.order_number === ord.order_number ? "selected" : ""
                            }`}
                            onClick={() => {
                              setLookupOrderNo(ord.order_number);
                              const c = ord.customer_email || customerUser?.email || "";
                              setLookupContact(c);
                              fetchOrderDetails(ord.order_number, c);
                            }}
                          >
                            <strong>#{ord.order_number}</strong>
                            <span className="rx-chip-status">{ord.order_status}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Order Lookup Form */}
                  <form className="rx-lookup-form" onSubmit={handleOrderLookupSubmit}>
                    <div className="rx-field">
                      <label htmlFor="rx-order-id">Order Number</label>
                      <input
                        id="rx-order-id"
                        type="text"
                        className="rx-input"
                        placeholder="e.g. ORD-1788..."
                        value={lookupOrderNo}
                        onChange={(e) => setLookupOrderNo(e.target.value)}
                        required
                      />
                    </div>
                    <div className="rx-field">
                      <label htmlFor="rx-order-contact">Order Email or Phone</label>
                      <input
                        id="rx-order-contact"
                        type="text"
                        className="rx-input"
                        placeholder="customer@email.com or +91..."
                        value={lookupContact}
                        onChange={(e) => setLookupContact(e.target.value)}
                        required={!customerUser}
                      />
                    </div>
                    <button type="submit" className="rx-primary-btn" disabled={lookupLoading}>
                      <SearchIcon fontSize="small" />
                      <span>{lookupLoading ? "Searching..." : "Find Order"}</span>
                    </button>
                  </form>

                  {lookupError && <div className="rx-alert rx-alert-error">{lookupError}</div>}
                  {submitSuccess && (
                    <div className="rx-alert rx-alert-success">
                      <span>{submitSuccess}</span>
                      <button
                        type="button"
                        className="rx-secondary-btn"
                        onClick={() => setPortalMode("status")}
                      >
                        View Status
                      </button>
                    </div>
                  )}
                  {submitError && <div className="rx-alert rx-alert-error">{submitError}</div>}

                  {/* Found Order Details & Interactive Form */}
                  {activeOrder && (
                    <div className="rx-order-panel">
                      <div className="rx-order-summary">
                        <div>
                          <span className="rx-summary-label">Order Number</span>
                          <span className="rx-summary-val">#{activeOrder.order_number}</span>
                        </div>
                        <div>
                          <span className="rx-summary-label">Order Status</span>
                          <span className={`rx-status-pill rx-status-${activeOrder.order_status}`}>
                            {String(activeOrder.order_status || "").replace(/_/g, " ")}
                          </span>
                        </div>
                        <div>
                          <span className="rx-summary-label">Ordered On</span>
                          <span className="rx-summary-val">{formatDate(activeOrder.created_at)}</span>
                        </div>
                        <div>
                          <span className="rx-summary-label">Total Paid</span>
                          <span className="rx-summary-val">{formatCurrency(activeOrder.total_amount)}</span>
                        </div>
                      </div>

                      {activeOrder.order_status !== "delivered" ? (
                        <div className="rx-alert rx-alert-info">
                          <div>
                            <strong>Eligible once delivered:</strong> Order #{activeOrder.order_number} is currently{" "}
                            <strong>{String(activeOrder.order_status).replace(/_/g, " ")}</strong>. Returns and
                            size exchanges open automatically after delivery.
                          </div>
                          <button
                            type="button"
                            className="rx-secondary-btn"
                            onClick={() => {
                              localStorage.setItem("ot_order_number", activeOrder.order_number);
                              navigate("/usertab/track-order", {
                                state: {
                                  order_number: activeOrder.order_number,
                                  customer_email: activeOrder.customer_email,
                                  customer_phone: activeOrder.customer_phone,
                                },
                              });
                            }}
                          >
                            Track Order
                          </button>
                        </div>
                      ) : (
                        <form className="rx-request-grid" onSubmit={handleSubmitReturnRequest}>
                          {/* Request Type */}
                          <div className="rx-field rx-full-span">
                            <label>Request Type</label>
                            <div className="rx-toggle-row">
                              <button
                                type="button"
                                className={`rx-toggle-btn ${serviceType === "Return" ? "active" : ""}`}
                                onClick={() => setServiceType("Return")}
                              >
                                <AccountBalanceWalletOutlinedIcon fontSize="small" />
                                <span>Refund Return</span>
                              </button>
                              <button
                                type="button"
                                className={`rx-toggle-btn ${serviceType === "Exchange" ? "active" : ""}`}
                                onClick={() => setServiceType("Exchange")}
                              >
                                <SyncAltOutlinedIcon fontSize="small" />
                                <span>Size / Fit Exchange</span>
                              </button>
                            </div>
                          </div>

                          {/* Item Selector */}
                          <div className="rx-field rx-full-span">
                            <label>Select Garment from Order ({activeOrder.items?.length || 0})</label>
                            <div className="rx-items-select-list">
                              {(activeOrder.items || []).map((item) => {
                                const isChosen = String(selectedOrderItem?.id) === String(item.id);
                                const existing = (activeOrder.return_requests || []).find(
                                  (r) =>
                                    String(r.order_item_id) === String(item.id) &&
                                    !["rejected", "cancelled"].includes(String(r.return_status).toLowerCase())
                                );
                                return (
                                  <div
                                    key={item.id || item.product_name}
                                    className={`rx-item-option ${isChosen ? "selected" : ""}`}
                                    onClick={() => {
                                      setSelectedItemId(String(item.id || ""));
                                      setReturnQty(1);
                                    }}
                                  >
                                    <div className="rx-item-option-left">
                                      <input
                                        type="radio"
                                        name="selectedOrderItem"
                                        checked={isChosen}
                                        onChange={() => setSelectedItemId(String(item.id || ""))}
                                      />
                                      <div>
                                        <span className="rx-item-name">
                                          {item.product_name || item.name}
                                        </span>
                                        <span className="rx-item-meta">
                                          {item.size ? `Size: ${item.size}` : "Standard"}
                                          {item.color ? ` • Color: ${item.color}` : ""}
                                          {` • Ordered Qty: ${item.quantity}`}
                                        </span>
                                      </div>
                                    </div>
                                    <div>
                                      {existing ? (
                                        <span className={`rx-status-pill rx-status-${existing.return_status}`}>
                                          #{existing.id} • {existing.return_status}
                                        </span>
                                      ) : (
                                        <strong>{formatCurrency(item.product_price || item.price)}</strong>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>

                          {/* Quantity */}
                          <div className="rx-field">
                            <label htmlFor="rx-qty">Return Quantity</label>
                            <select
                              id="rx-qty"
                              className="rx-select"
                              value={returnQty}
                              onChange={(e) => setReturnQty(Number(e.target.value))}
                            >
                              {Array.from(
                                { length: Math.max(1, Number(selectedOrderItem?.quantity || 1)) },
                                (_, i) => i + 1
                              ).map((num) => (
                                <option key={num} value={num}>
                                  {num} {num === 1 ? "piece" : "pieces"}
                                </option>
                              ))}
                            </select>
                          </div>

                          {/* Reason */}
                          <div className="rx-field">
                            <label htmlFor="rx-reason">Primary Reason</label>
                            <select
                              id="rx-reason"
                              className="rx-select"
                              value={returnReason}
                              onChange={(e) => setReturnReason(e.target.value)}
                              required
                            >
                              <option value="Size & Fit Issue">Size &amp; Fit Issue</option>
                              <option value="Damaged / Defective Item">Damaged / Defective Item</option>
                              <option value="Received Wrong Piece">Received Wrong Piece</option>
                              <option value="Quality Not as Expected">Quality Not as Expected</option>
                              <option value="Change of Preference">Change of Preference</option>
                            </select>
                          </div>

                          {/* Replacement Size if Exchange */}
                          {serviceType === "Exchange" && (
                            <div className="rx-field rx-full-span">
                              <label>Preferred Replacement Size</label>
                              <div className="rx-size-pills">
                                {REPLACEMENT_SIZES.map((sz) => (
                                  <button
                                    key={sz}
                                    type="button"
                                    className={`rx-size-pill ${exchangeSize === sz ? "active" : ""}`}
                                    onClick={() => setExchangeSize(sz)}
                                  >
                                    {sz}
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}

                          {/* Notes */}
                          <div className="rx-field rx-full-span">
                            <label htmlFor="rx-notes">Additional Notes / Feedback</label>
                            <textarea
                              id="rx-notes"
                              rows={3}
                              className="rx-textarea"
                              placeholder="Share fit details, defect notes, or pickup instructions..."
                              value={returnNotes}
                              onChange={(e) => setReturnNotes(e.target.value)}
                            />
                          </div>

                          {/* Submit Bar */}
                          <div className="rx-submit-bar rx-full-span">
                            <div>
                              <span className="rx-summary-label">
                                {serviceType === "Exchange" ? "Exchange Item Value" : "Verified Refund Estimate"}
                              </span>
                              <span className="rx-summary-val">
                                {formatCurrency(
                                  Number(selectedOrderItem?.product_price || selectedOrderItem?.price || 0) *
                                    returnQty
                                )}
                              </span>
                            </div>

                            {existingItemReturn ? (
                              <span className="rx-status-pill rx-status-requested">
                                Request #{existingItemReturn.id} Already Active ({existingItemReturn.return_status})
                              </span>
                            ) : (
                              <button
                                type="submit"
                                className="rx-primary-btn"
                                disabled={submitLoading || !selectedOrderItem}
                              >
                                {submitLoading
                                  ? "Submitting..."
                                  : serviceType === "Exchange"
                                  ? "Confirm Size Exchange Pickup"
                                  : "Confirm & Schedule Return Pickup"}
                              </button>
                            )}
                          </div>
                        </form>
                      )}
                    </div>
                  )}
                </>
              ) : (
                <>
                  {/* Track Return Request Status */}
                  <form className="rx-lookup-form" onSubmit={handleTrackReturnStatus}>
                    <div className="rx-field">
                      <label htmlFor="rx-ret-id">Return Request ID</label>
                      <input
                        id="rx-ret-id"
                        type="text"
                        className="rx-input"
                        placeholder="e.g. 14"
                        value={trackReturnId}
                        onChange={(e) => setTrackReturnId(e.target.value)}
                        required
                      />
                    </div>
                    <div className="rx-field">
                      <label htmlFor="rx-ret-contact">Order Email or Phone</label>
                      <input
                        id="rx-ret-contact"
                        type="text"
                        className="rx-input"
                        placeholder="customer@email.com or +91..."
                        value={lookupContact}
                        onChange={(e) => setLookupContact(e.target.value)}
                        required={!customerUser}
                      />
                    </div>
                    <button type="submit" className="rx-primary-btn" disabled={trackReturnLoading}>
                      <SearchIcon fontSize="small" />
                      <span>{trackReturnLoading ? "Checking..." : "Check Status"}</span>
                    </button>
                  </form>

                  {trackReturnError && <div className="rx-alert rx-alert-error">{trackReturnError}</div>}

                  {(trackedReturn ? [trackedReturn] : returnHistory).length > 0 ? (
                    <div className="rx-history-list">
                      {(trackedReturn ? [trackedReturn] : returnHistory).map((req) => {
                        const st = String(req.return_status || "requested").toLowerCase();
                        return (
                          <div key={req.id} className="rx-history-card">
                            <div className="rx-history-top">
                              <span className="rx-history-title">
                                Return Request #{req.id} • Order #{req.order_number}
                              </span>
                              <span className={`rx-status-pill rx-status-${st}`}>{st}</span>
                            </div>
                            <div className="rx-history-meta">
                              <span>
                                <strong>Item:</strong> {req.product_name || `Product #${req.product_id}`}{" "}
                                {req.product_size ? `(${req.product_size})` : ""} × {req.return_quantity || 1}
                              </span>
                              <span>
                                <strong>Reason:</strong> {req.return_reason}
                              </span>
                              <span>
                                <strong>Refund:</strong> {formatCurrency(req.refund_amount)}
                              </span>
                              <span>
                                <strong>Submitted:</strong> {formatDate(req.created_at)}
                              </span>
                            </div>
                            {req.return_description && (
                              <div className="rx-item-meta">{req.return_description}</div>
                            )}
                            {st === "rejected" ? (
                              <div className="rx-alert rx-alert-error" style={{ marginTop: 0 }}>
                                This request was marked as rejected. Reach out to support with your Order ID if you need clarification.
                              </div>
                            ) : (
                              <div className="rx-progress-row">
                                <div className="rx-progress-step done">1. Requested</div>
                                <div
                                  className={`rx-progress-step ${
                                    st === "approved" || st === "completed" ? "done" : ""
                                  }`}
                                >
                                  2. Approved &amp; Pickup
                                </div>
                                <div className={`rx-progress-step ${st === "completed" ? "done" : ""}`}>
                                  3. Completed &amp; Refunded
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="rx-alert rx-alert-info">
                      {customerUser
                        ? "You have no return or exchange requests yet."
                        : "Enter your Return Request ID and order email/phone above to view real-time status."}
                    </div>
                  )}
                </>
              )}
            </div>
          </section>

          {/* 3-Step Process Journey */}
          <section className="support-process-section">
            <div className="support-section-header">
              <span className="support-section-tag">How It Works</span>
              <h2 className="support-section-title">Seamless 3-Step Process</h2>
              <p className="support-section-desc">
                We make returns and exchanges as straightforward as placing your original order.
              </p>
            </div>

            <div className="support-process-grid">
              <div className="support-process-card">
                <span className="support-process-step-num">01</span>
                <div className="support-process-icon-box">
                  <AssignmentReturnOutlinedIcon style={{ fontSize: "1.5rem" }} />
                </div>
                <h3>1. Submit Request</h3>
                <p>
                  Select your delivered order above or in Order Tracking. Choose a refund return or
                  your preferred replacement size in seconds.
                </p>
              </div>

              <div className="support-process-card">
                <span className="support-process-step-num">02</span>
                <div className="support-process-icon-box">
                  <LocalShippingOutlinedIcon style={{ fontSize: "1.5rem" }} />
                </div>
                <h3>2. Doorstep Pickup</h3>
                <p>
                  Keep the unworn garment intact in its original packaging with brand tags attached.
                  Our courier partner collects the parcel from your doorstep.
                </p>
              </div>

              <div className="support-process-card">
                <span className="support-process-step-num">03</span>
                <div className="support-process-icon-box">
                  <SyncAltOutlinedIcon style={{ fontSize: "1.5rem" }} />
                </div>
                <h3>3. Refund or Exchange Dispatch</h3>
                <p>
                  Once inspected at our Tirupur atelier, refunds settle within 3–5 business days or
                  your replacement size is dispatched immediately.
                </p>
              </div>
            </div>
          </section>

          {/* 4 Policy Pillars Grid */}
          <section className="support-pillars-grid">
            <div className="support-pillar-card">
              <div className="support-pillar-icon">
                <AccessTimeOutlinedIcon />
              </div>
              <h4 className="support-pillar-title">7-Day Window</h4>
              <p className="support-pillar-desc">
                Request a return or exchange within 7 days of verified parcel delivery.
              </p>
            </div>

            <div className="support-pillar-card">
              <div className="support-pillar-icon">
                <LocalShippingOutlinedIcon />
              </div>
              <h4 className="support-pillar-title">Complimentary Pickup</h4>
              <p className="support-pillar-desc">
                Zero reverse pickup fees on defective items, wrong shipments, and first size exchanges.
              </p>
            </div>

            <div className="support-pillar-card">
              <div className="support-pillar-icon">
                <AccountBalanceWalletOutlinedIcon />
              </div>
              <h4 className="support-pillar-title">100% Refund</h4>
              <p className="support-pillar-desc">
                Direct refund back to your original UPI, card, or bank account for COD orders.
              </p>
            </div>

            <div className="support-pillar-card">
              <div className="support-pillar-icon">
                <VerifiedUserOutlinedIcon />
              </div>
              <h4 className="support-pillar-title">24-Hr Inspection</h4>
              <p className="support-pillar-desc">
                Fast quality check turnaround upon arrival for prompt refund settlement.
              </p>
            </div>
          </section>

          {/* Eligibility Checklist */}
          <section className="support-eligibility-section">
            <div className="support-section-header">
              <span className="support-section-tag">Guidelines</span>
              <h2 className="support-section-title">Item Eligibility Breakdown</h2>
              <p className="support-section-desc">
                Please review which garments qualify for a refund return or size exchange.
              </p>
            </div>

            <div className="support-eligibility-grid">
              <div className="support-eligibility-card valid">
                <div className="support-eligibility-header">
                  <div className="support-eligibility-header-icon">
                    <CheckCircleOutlineOutlinedIcon />
                  </div>
                  <h3>Eligible for Return / Exchange</h3>
                </div>
                <ul className="support-eligibility-list">
                  <li className="support-eligibility-item">
                    <CheckCircleOutlineOutlinedIcon />
                    <span>Unworn, unwashed, and undamaged garments in original condition.</span>
                  </li>
                  <li className="support-eligibility-item">
                    <CheckCircleOutlineOutlinedIcon />
                    <span>All original brand tags, neck labels, and packaging intact.</span>
                  </li>
                  <li className="support-eligibility-item">
                    <CheckCircleOutlineOutlinedIcon />
                    <span>Garments received damaged, stained, or with manufacturing flaws.</span>
                  </li>
                  <li className="support-eligibility-item">
                    <CheckCircleOutlineOutlinedIcon />
                    <span>Incorrect size, style, or color delivered compared to your order.</span>
                  </li>
                </ul>
              </div>

              <div className="support-eligibility-card invalid">
                <div className="support-eligibility-header">
                  <div className="support-eligibility-header-icon">
                    <HighlightOffOutlinedIcon />
                  </div>
                  <h3>Non-Returnable Items</h3>
                </div>
                <ul className="support-eligibility-list">
                  <li className="support-eligibility-item">
                    <HighlightOffOutlinedIcon />
                    <span>Custom-printed or bespoke Studio garments unless received defective.</span>
                  </li>
                  <li className="support-eligibility-item">
                    <HighlightOffOutlinedIcon />
                    <span>Items showing wear, wash signs, perfume scents, or alterations.</span>
                  </li>
                  <li className="support-eligibility-item">
                    <HighlightOffOutlinedIcon />
                    <span>Missing brand hangtags or original protective packaging.</span>
                  </li>
                  <li className="support-eligibility-item">
                    <HighlightOffOutlinedIcon />
                    <span>Requests submitted outside the 7-day post-delivery window.</span>
                  </li>
                </ul>
              </div>
            </div>
          </section>

          {/* Interactive Policy Filter Tabs & Cards */}
          <section aria-label="Detailed Policy Breakdown">
            <div className="support-section-header">
              <span className="support-section-tag">Policy Details</span>
              <h2 className="support-section-title">Refunds, Exchanges &amp; Timelines</h2>
            </div>

            <div className="rx-policy-tabs" role="tablist">
              {[
                { key: "all", label: "All Topics" },
                { key: "refunds", label: "Refund Timelines" },
                { key: "exchanges", label: "Size Exchanges" },
                { key: "logistics", label: "Pickup & Fees" },
                { key: "defective", label: "Damaged Items" },
              ].map((t) => (
                <button
                  key={t.key}
                  type="button"
                  role="tab"
                  aria-selected={activePolicyTab === t.key}
                  className={`rx-policy-tab ${activePolicyTab === t.key ? "active" : ""}`}
                  onClick={() => setActivePolicyTab(t.key)}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="support-policy-breakdown">
              {showPolicyCard("refunds") && (
                <div className="support-policy-card">
                  <div className="support-policy-card-header">
                    <div className="support-policy-card-icon">
                      <AccountBalanceWalletOutlinedIcon />
                    </div>
                    <h3>Refund Modes &amp; Timelines</h3>
                  </div>
                  <p>
                    Once your parcel clears inspection at our atelier, refunds are initiated within 24 hours:
                  </p>
                  <table className="support-policy-table">
                    <thead>
                      <tr>
                        <th>Payment Method</th>
                        <th>Settlement Time</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td>UPI / Digital Wallets</td>
                        <td>24 – 48 Hours</td>
                      </tr>
                      <tr>
                        <td>Credit / Debit Cards</td>
                        <td>3 – 5 Business Days</td>
                      </tr>
                      <tr>
                        <td>Net Banking</td>
                        <td>3 – 5 Business Days</td>
                      </tr>
                      <tr>
                        <td>Cash on Delivery (COD)</td>
                        <td>Direct Bank Transfer (NEFT / IMPS)</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              )}

              {showPolicyCard("exchanges") && (
                <div className="support-policy-card">
                  <div className="support-policy-card-header">
                    <div className="support-policy-card-icon">
                      <SyncAltOutlinedIcon />
                    </div>
                    <h3>Size &amp; Fit Exchange Policy</h3>
                  </div>
                  <p>
                    Need a tighter or looser fit? Select <strong>Size / Fit Exchange</strong> in the
                    portal above and choose your preferred replacement size across available stock.
                  </p>
                  <p>
                    <strong>Seamless Swap:</strong> Once pickup is completed and verified, your replacement
                    garment dispatches immediately. If your requested size is unavailable, we issue a
                    full refund.
                  </p>
                </div>
              )}

              {showPolicyCard("logistics") && (
                <div className="support-policy-card">
                  <div className="support-policy-card-header">
                    <div className="support-policy-card-icon">
                      <LocalShippingOutlinedIcon />
                    </div>
                    <h3>Reverse Logistics &amp; Shipping Fees</h3>
                  </div>
                  <p>
                    <strong>Complimentary Pickup:</strong> Defective products, incorrect items delivered,
                    and your first size exchange include 100% free doorstep pickup.
                  </p>
                  <p>
                    <strong>Elective Returns:</strong> For change-of-preference returns on non-defective items,
                    standard courier pickup fees may apply if outside complimentary exchange coverage.
                  </p>
                </div>
              )}

              {showPolicyCard("defective") && (
                <div className="support-policy-card">
                  <div className="support-policy-card-header">
                    <div className="support-policy-card-icon">
                      <VerifiedUserOutlinedIcon />
                    </div>
                    <h3>Damaged or Wrong Item Protocol</h3>
                  </div>
                  <p>
                    Received a damaged or incorrect garment? Submit your request above within 48 hours of
                    delivery and share unboxing photos via WhatsApp or email to{" "}
                    <strong>{supportEmail}</strong> for priority instant approval.
                  </p>
                </div>
              )}
            </div>
          </section>

          {/* Frequently Asked Questions */}
          <section className="support-faq-section">
            <div className="support-section-header">
              <span className="support-section-tag">FAQ</span>
              <h2 className="support-section-title">Frequently Asked Questions</h2>
            </div>

            <div className="support-faq-grid">
              <div className="support-faq-card">
                <h4 className="support-faq-question">
                  <HelpOutlineOutlinedIcon style={{ fontSize: "1.15rem", color: "#111827" }} />
                  How do I book a return or exchange?
                </h4>
                <p className="support-faq-answer">
                  Use the Self-Service Portal at the top of this page with your Order Number and email/phone,
                  or initiate it directly inside your Track Order page once delivered.
                </p>
              </div>

              <div className="support-faq-card">
                <h4 className="support-faq-question">
                  <HelpOutlineOutlinedIcon style={{ fontSize: "1.15rem", color: "#111827" }} />
                  Can I return custom studio T-shirts?
                </h4>
                <p className="support-faq-answer">
                  Bespoke Custom Studio garments are printed to your exact design and therefore non-returnable,
                  unless the garment arrived damaged or misprinted.
                </p>
              </div>

              <div className="support-faq-card">
                <h4 className="support-faq-question">
                  <HelpOutlineOutlinedIcon style={{ fontSize: "1.15rem", color: "#111827" }} />
                  How long does doorstep pickup take?
                </h4>
                <p className="support-faq-answer">
                  After approval, our courier partner typically completes pickup within 24 to 48 business
                  hours at your delivery address.
                </p>
              </div>

              <div className="support-faq-card">
                <h4 className="support-faq-question">
                  <HelpOutlineOutlinedIcon style={{ fontSize: "1.15rem", color: "#111827" }} />
                  Where do I track an existing return request?
                </h4>
                <p className="support-faq-answer">
                  Switch to the <strong>Track Status</strong> tab in the portal above to see every stage
                  from Requested to Approved and Completed.
                </p>
              </div>
            </div>
          </section>

          {/* Concierge Support Contact Banner */}
          <section className="support-concierge-banner">
            <div className="support-concierge-content">
              <h3>Need Personal Return Assistance?</h3>
              <p>
                Our support team is available Monday – Saturday (9:00 AM – 6:00 PM IST) for quick return
                approvals and sizing guidance.
              </p>
            </div>

            <div className="support-concierge-actions">
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="support-concierge-btn-wa"
              >
                <WhatsAppIcon style={{ fontSize: "1.15rem" }} />
                <span>Chat on WhatsApp</span>
              </a>

              <a
                href={`mailto:${supportEmail}?subject=Return%20%2F%20Exchange%20Inquiry`}
                className="support-concierge-btn-mail"
              >
                <EmailOutlinedIcon style={{ fontSize: "1.15rem" }} />
                <span>Email Support</span>
              </a>
            </div>
          </section>

          <p className="support-return-update-tag">
            Policy Effective: December 2026 • Humming Tone Atelier
          </p>
        </div>
      </main>

      <UserFooter />
    </div>
  );
};

export default ReturnExchange;
