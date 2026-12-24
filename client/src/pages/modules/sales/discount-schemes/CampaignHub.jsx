/**
 * @fileoverview CampaignHub component.
 * Promotional Campaigns hub following OmniSuite UI design.
 */

import React from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Tag, Percent, Gift, ChevronRight } from "lucide-react";

export default function CampaignHub() {
  return (
    <div className="space-y-4">
      {/* Canonical Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Link
            to="/sales?section=Pricing%20%26%20Discounts"
            className="btn btn-secondary inline-flex items-center gap-1.5"
          >
            <ArrowLeft size={16} /> Back
          </Link>
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Tag size={24} className="text-brand-900 dark:text-brand-400" />
              Promotional Campaigns
            </h1>
            <p className="text-slate-500 dark:text-slate-400 text-sm mt-0.5">
              Choose a campaign type to create and manage promotions
            </p>
          </div>
        </div>
      </div>

      {/* Campaign Type Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Link
          to="/sales/discount-schemes/discount"
          className="card p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-brand dark:hover:border-brand-500 shadow-sm hover:shadow-md transition-all group flex flex-col justify-between"
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="w-12 h-12 rounded-full flex items-center justify-center bg-sky-50 dark:bg-sky-950/40 text-sky-600 dark:text-sky-400">
                <Percent size={24} />
              </div>
              <span className="badge badge-info">Discounts</span>
            </div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 group-hover:text-brand transition-colors">
              Discount Campaigns
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
              Create percentage-based or fixed-amount discount campaigns. Set
              discount values, validity periods, and link items to offer
              targeted price reductions.
            </p>
          </div>
          <div className="pt-4 mt-5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-sm font-semibold text-brand">
            <span>Manage Discount Campaigns</span>
            <ChevronRight size={16} className="group-hover:translate-x-0.5 transition-transform" />
          </div>
        </Link>

        <Link
          to="/sales/discount-schemes/purchase-reward"
          className="card p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-brand dark:hover:border-brand-500 shadow-sm hover:shadow-md transition-all group flex flex-col justify-between"
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="w-12 h-12 rounded-full flex items-center justify-center bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400">
                <Gift size={24} />
              </div>
              <span className="badge badge-success">Rewards</span>
            </div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 group-hover:text-brand transition-colors">
              Purchase Reward Campaigns
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
              Reward scheme: buy a specific quantity of an item and get the same
              or another item free. Define purchase items, reward items,
              required quantity, and campaign limits that auto-expire when
              exhausted.
            </p>
          </div>
          <div className="pt-4 mt-5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-sm font-semibold text-brand">
            <span>Manage Purchase Reward Campaigns</span>
            <ChevronRight size={16} className="group-hover:translate-x-0.5 transition-transform" />
          </div>
        </Link>
      </div>
    </div>
  );
}
