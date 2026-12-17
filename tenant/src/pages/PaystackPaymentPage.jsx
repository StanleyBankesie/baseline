import React, { useState, useEffect } from "react";
import { Link, useParams, useNavigate } from "react-router-dom";
import tenantApi from "../api/client.js";
import { toast } from "react-toastify";
import { Wallet, ArrowLeft, CheckCircle2, Clock } from "lucide-react";

const fmt = (n) => Number(n || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function PaystackPaymentPage() {
  const { billId } = useParams();
  const navigate = useNavigate();
  const [bill, setBill] = useState(null);
  const [loading, setLoading] = useState(false);
  const [paymentLoading, setPaymentLoading] = useState(false);
  const [amount, setAmount] = useState("");
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const token = localStorage.getItem("tenant_portal_token");

  useEffect(() => {
    tenantApi
      .getBill(billId, token)
      .then((res) => {
        const b = res.data.bill || res.data || null;
        setBill(b);
        if (b) {
          setAmount(String(b.balance_due || 0));
          setEmail(b.contact_email || "");
          setName(b.tenant_name || "");
          setPhone(b.contact_phone || "");
        }
      })
      .catch(() => toast.error("Failed to load bill"))
      .finally(() => setLoading(false));
  }, [billId, token]);

  const handleInitializePayment = async (e) => {
    e.preventDefault();
    if (!amount || Number(amount) <= 0) {
      toast.error("Please enter a valid amount");
      return;
    }
    setPaymentLoading(true);
    try {
      const res = await tenantApi.paystackInitialize(
        {
          amount: Number(amount),
          billId,
          email,
          name,
          mobile: phone,
        },
        token,
      );

      const { access_code, reference } = res.data;

      if (window.PaystackPop) {
        openPaystackPopup(access_code, reference);
      } else {
        const script = document.createElement("script");
        script.src = "https://js.paystack.co/v2/inline.js";
        script.onload = () => openPaystackPopup(access_code, reference);
        script.onerror = () => {
          toast.error("Failed to load payment gateway");
          setPaymentLoading(false);
        };
        document.head.appendChild(script);
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to initialize payment");
      setPaymentLoading(false);
    }
  };

  const openPaystackPopup = (access_code, reference) => {
    const handler = new window.PaystackPop();
    handler.resumeTransaction(access_code, {
      onSuccess: async (transaction) => {
        try {
          const verifyRes = await tenantApi.paystackVerify(transaction.reference, token);
          if (verifyRes.data.success) {
            toast.success("Payment successful!");
            navigate(`/bills/${billId}`);
          } else {
            toast.error("Payment verification failed");
          }
        } catch (err) {
          toast.error(err?.response?.data?.message || "Payment verification failed");
        } finally {
          setPaymentLoading(false);
        }
      },
      onCancel: () => {
        toast.info("Payment cancelled");
        setPaymentLoading(false);
      },
      onClose: () => {
        setPaymentLoading(false);
      },
    });
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <p className="text-slate-500">Loading bill...</p>
      </div>
    );
  }

  if (!bill) {
    return (
      <div className="flex items-center justify-center h-64">
        <p className="text-slate-500">Bill not found.</p>
      </div>
    );
  }

  const balance = Number(bill.balance_due || 0);

  return (
    <div className="max-w-md mx-auto space-y-6">
      <div className="flex items-center gap-2">
        <ArrowLeft size={18} className="text-slate-400 hover:text-slate-600 cursor-pointer" onClick={() => navigate(`/bills/${billId}`)} />
        <Link to={`/bills/${billId}`} className="text-sm text-slate-500 hover:text-slate-700 dark:hover:text-slate-300">
          Back to Bill
        </Link>
      </div>

      <div className="card p-6">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            Pay Bill
          </h2>
          <span className="badge badge-error">{bill.payment_status || "UNPAID"}</span>
        </div>

        <div className="mb-6">
          <p className="text-xs font-semibold text-slate-500 uppercase mb-1">Bill Number</p>
          <p className="text-sm font-mono text-slate-900 dark:text-white">{bill.bill_no || `#${bill.id}`}</p>
        </div>

        <form onSubmit={handleInitializePayment} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
              Amount to Pay (₵)
            </label>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-2">
              Outstanding balance: ₵{fmt(balance)}
            </p>
            <input
              type="number"
              step="0.01"
              min="0.01"
              className="input"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.00"
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
              Email Address
            </label>
            <input
              type="email"
              className="input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
              Full Name
            </label>
            <input
              type="text"
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Enter your full name"
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
              Phone Number
            </label>
            <input
              type="tel"
              className="input"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Enter your phone number"
              required
            />
          </div>

          <button
            type="submit"
            disabled={paymentLoading}
            className="btn-primary w-full disabled:opacity-60 flex items-center justify-center gap-2"
          >
            {paymentLoading ? (
              <>
                <Clock size={16} className="animate-spin" /> Processing...
              </>
            ) : (
              <>
                <Wallet size={18} /> Pay with Paystack
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
