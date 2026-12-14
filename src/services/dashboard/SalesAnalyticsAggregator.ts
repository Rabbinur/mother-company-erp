import mongoose from "mongoose";
import { Order } from "@/models/Order";
import { Customer } from "@/models/Customer";
import { SalesReturn } from "@/models/SalesReturn";
import { roundMoney, addMoney, subtractMoney } from "../AccountingService";
import type {
  DashboardDateRange,
  SalesTimelinePoint,
  DealershipSalesItem,
  TopProductSalesItem,
  TopCustomerItem,
  SalesReturnsSummary,
} from "./types";

export interface SalesAggregationResult {
  sales: {
    timeline: SalesTimelinePoint[];
    dealershipComparison: DealershipSalesItem[];
    topProducts: TopProductSalesItem[];
    topCustomers: TopCustomerItem[];
    returnsSummary: SalesReturnsSummary;
  };
  currentPeriodGrossSales: number;
  currentPeriodNetSales: number;
  currentPeriodCost: number;
  priorPeriodSales: number;
  salesGrowthPercentage: number;
  totalReturnsAmount: number;
  netSales: number;
  grossProfit: number;
  productSalesMap: Map<string, { product: any; variant: any; name: string; sku: string; qty: number; revenue: number; cost: number }>;
  dealershipSalesMap: Map<string, { sales: number; count: number }>;
}

export class SalesAnalyticsAggregator {
  static async aggregateSales(params: {
    businessId: mongoose.Types.ObjectId;
    dealershipId?: mongoose.Types.ObjectId;
    principalCompanyId?: mongoose.Types.ObjectId;
    dateRange: DashboardDateRange;
    dealerships: any[];
    dealershipMap: Map<string, { name: string; code: string }>;
    custBalanceMap: Map<string, number>;
  }): Promise<SalesAggregationResult> {
    const { businessId, dealershipId, principalCompanyId, dateRange, dealerships, dealershipMap, custBalanceMap } = params;

    const minDate =
      dateRange.priorStartDate < dateRange.startDate ? dateRange.priorStartDate : dateRange.startDate;
    const maxDate =
      dateRange.endDate > dateRange.priorEndDate ? dateRange.endDate : dateRange.priorEndDate;

    const baseScope: Record<string, any> = {
      businessId,
      ...(dealershipId ? { dealershipId } : {}),
      ...(principalCompanyId ? { principalCompanyId } : {}),
      $or: [
        { orderDate: { $gte: minDate, $lte: maxDate } },
        { fulfilledDate: { $gte: minDate, $lte: maxDate } },
      ],
    };

    const fulfilledStatusExpr = {
      $or: [
        { $in: ["$orderStatus", ["FULFILLED", "fulfilled", "DELIVERED", "delivered"]] },
        { $eq: ["$fulfillmentStatus", "fulfilled"] },
        { $in: ["$status", ["FULFILLED", "fulfilled", "DELIVERED", "delivered"]] },
        { $in: ["$deliveryStatus", ["DELIVERED", "delivered"]] },
      ],
    };

    const currentDateExpr = {
      $or: [
        {
          $and: [
            { $gte: ["$fulfilledDate", dateRange.startDate] },
            { $lte: ["$fulfilledDate", dateRange.endDate] },
          ],
        },
        {
          $and: [
            { $gte: ["$orderDate", dateRange.startDate] },
            { $lte: ["$orderDate", dateRange.endDate] },
          ],
        },
      ],
    };

    const priorDateExpr = {
      $or: [
        {
          $and: [
            { $gte: ["$fulfilledDate", dateRange.priorStartDate] },
            { $lte: ["$fulfilledDate", dateRange.priorEndDate] },
          ],
        },
        {
          $and: [
            { $gte: ["$orderDate", dateRange.priorStartDate] },
            { $lte: ["$orderDate", dateRange.priorEndDate] },
          ],
        },
      ],
    };

    const returnFilter: Record<string, any> = {
      businessId,
      status: { $in: ["approved", "settled", "APPROVED", "SETTLED"] },
      createdAt: { $gte: dateRange.startDate, $lte: dateRange.endDate },
    };
    if (dealershipId) returnFilter.dealershipId = dealershipId;

    const [aggResult, salesReturns] = await Promise.all([
      Order.aggregate([
        { $match: baseScope },
        { $match: { $expr: fulfilledStatusExpr } },
        {
          $addFields: {
            _grossVal: {
              $ifNull: [
                "$subtotal",
                {
                  $add: [
                    { $ifNull: ["$grandTotal", { $ifNull: ["$totalAmount", 0] }] },
                    { $ifNull: ["$discountTotal", { $ifNull: ["$totalDiscount", 0] }] },
                  ],
                },
              ],
            },
            _netVal: {
              $ifNull: ["$totalAmount", { $ifNull: ["$grandTotal", { $ifNull: ["$subtotal", 0] }] }],
            },
            _orderCost: {
              $cond: [
                { $gt: [{ $ifNull: ["$totalCost", 0] }, 0] },
                "$totalCost",
                {
                  $reduce: {
                    input: { $ifNull: ["$items", []] },
                    initialValue: 0,
                    in: {
                      $add: [
                        "$$value",
                        {
                          $multiply: [
                            { $ifNull: ["$$this.costPrice", 0] },
                            { $ifNull: ["$$this.quantity", 1] },
                          ],
                        },
                      ],
                    },
                  },
                },
              ],
            },
            _timelineDate: {
              $dateToString: {
                format: "%Y-%m-%d",
                date: { $ifNull: ["$fulfilledDate", "$orderDate"] },
              },
            },
          },
        },
        {
          $facet: {
            currentSummary: [
              { $match: { $expr: currentDateExpr } },
              {
                $group: {
                  _id: null,
                  grossSales: { $sum: "$_grossVal" },
                  netSales: { $sum: "$_netVal" },
                  totalCost: { $sum: "$_orderCost" },
                },
              },
            ],
            priorSummary: [
              { $match: { $expr: priorDateExpr } },
              { $group: { _id: null, priorSales: { $sum: "$_grossVal" } } },
            ],
            timeline: [
              { $match: { $expr: currentDateExpr } },
              {
                $group: {
                  _id: "$_timelineDate",
                  sales: { $sum: "$_grossVal" },
                  count: { $sum: 1 },
                },
              },
              { $sort: { _id: 1 } },
            ],
            dealerships: [
              { $match: { $expr: currentDateExpr } },
              {
                $group: {
                  _id: "$dealershipId",
                  sales: { $sum: "$_grossVal" },
                  count: { $sum: 1 },
                },
              },
            ],
            topCustomers: [
              { $match: { $expr: currentDateExpr } },
              {
                $group: {
                  _id: "$customerId",
                  total: { $sum: "$_grossVal" },
                  count: { $sum: 1 },
                },
              },
              { $sort: { total: -1 } },
              { $limit: 10 },
            ],
            productSales: [
              { $match: { $expr: currentDateExpr } },
              { $unwind: { path: "$items", preserveNullAndEmptyArrays: false } },
              {
                $group: {
                  _id: { $ifNull: ["$items.variantId", "$items.productId"] },
                  product: { $first: "$items.productId" },
                  variant: { $first: "$items.variantId" },
                  name: { $first: { $ifNull: ["$items.name", { $ifNull: ["$items.productName", "Product"] }] } },
                  sku: { $first: { $ifNull: ["$items.sku", ""] } },
                  qty: { $sum: { $ifNull: ["$items.quantity", 1] } },
                  revenue: {
                    $sum: {
                      $ifNull: [
                        "$items.totalPrice",
                        {
                          $multiply: [
                            { $ifNull: ["$items.unitPrice", { $ifNull: ["$items.customerPriceSnapshot", 0] }] },
                            { $ifNull: ["$items.quantity", 1] },
                          ],
                        },
                      ],
                    },
                  },
                  cost: {
                    $sum: {
                      $multiply: [
                        { $ifNull: ["$items.costPrice", 0] },
                        { $ifNull: ["$items.quantity", 1] },
                      ],
                    },
                  },
                },
              },
              { $sort: { revenue: -1 } },
            ],
          },
        },
      ]),
      SalesReturn.find(returnFilter).lean(),
    ]);

    const facet = aggResult[0] || {};
    const curSum = facet.currentSummary?.[0] || { grossSales: 0, netSales: 0, totalCost: 0 };
    const priSum = facet.priorSummary?.[0] || { priorSales: 0 };

    const currentPeriodGrossSales = roundMoney(curSum.grossSales || 0);
    const currentPeriodNetSales = roundMoney(curSum.netSales || 0);
    const currentPeriodCost = roundMoney(curSum.totalCost || 0);
    const priorPeriodSales = roundMoney(priSum.priorSales || 0);

    const productSalesMap = new Map<string, { product: any; variant: any; name: string; sku: string; qty: number; revenue: number; cost: number }>();
    for (const p of facet.productSales || []) {
      productSalesMap.set(String(p._id), {
        product: p.product,
        variant: p.variant,
        name: p.name || "Product",
        sku: p.sku || "",
        qty: p.qty || 0,
        revenue: roundMoney(p.revenue || 0),
        cost: roundMoney(p.cost || 0),
      });
    }

    const dealershipSalesMap = new Map<string, { sales: number; count: number }>();
    for (const d of facet.dealerships || []) {
      dealershipSalesMap.set(String(d._id), {
        sales: roundMoney(d.sales || 0),
        count: d.count || 0,
      });
    }

    const timelineMap = new Map<string, { sales: number; count: number }>();
    for (const t of facet.timeline || []) {
      if (t._id) {
        timelineMap.set(t._id, {
          sales: roundMoney(t.sales || 0),
          count: t.count || 0,
        });
      }
    }

    const salesGrowthPercentage =
      priorPeriodSales > 0
        ? roundMoney(((currentPeriodGrossSales - priorPeriodSales) / priorPeriodSales) * 100)
        : currentPeriodGrossSales > 0
        ? 100
        : 0;

    let totalReturnsAmount = 0;
    let refundedCash = 0;
    let creditNotesIssued = 0;

    for (const ret of salesReturns) {
      const rAmt = roundMoney(ret.totalRefundAmount || 0);
      totalReturnsAmount = addMoney(totalReturnsAmount, rAmt);
      if (ret.refundMethod === "cash" || ret.refundMethod === "bank_transfer") {
        refundedCash = addMoney(refundedCash, rAmt);
      } else {
        creditNotesIssued = addMoney(creditNotesIssued, rAmt);
      }
    }

    const netSales = Math.max(0, subtractMoney(currentPeriodNetSales, totalReturnsAmount));
    const grossProfit = Math.max(0, subtractMoney(netSales, currentPeriodCost));

    // Top-selling products
    const topProducts: TopProductSalesItem[] = Array.from(productSalesMap.values())
      .slice(0, 10)
      .map((p) => ({
        productId: String(p.product?._id || p.product),
        variantId: String(p.variant?._id || p.variant),
        name: p.name,
        sku: p.sku,
        quantitySold: p.qty,
        revenue: p.revenue,
        grossProfit: Math.max(0, subtractMoney(p.revenue, p.cost)),
      }));

    // Lookup ONLY top 10 customers with valid ObjectIds
    const topCustIds = (facet.topCustomers || [])
      .map((c: any) => (c?._id === null || c?._id === undefined ? "" : String(c._id).trim()))
      .filter((id: string) => mongoose.Types.ObjectId.isValid(id));
    const dbCusts = topCustIds.length
      ? await Customer.find({ _id: { $in: topCustIds } }, { name: 1, shopName: 1, phone: 1 }).lean()
      : [];
    const custInfoMap = new Map(dbCusts.map((c: any) => [String(c._id), c]));

    const topCustomers: TopCustomerItem[] = (facet.topCustomers || []).map((c: any) => {
      const cIdStr = String(c._id);
      const custObj = custInfoMap.get(cIdStr) as any;
      return {
        customerId: cIdStr,
        customerName: custObj?.name || "Customer",
        shopName: custObj?.shopName || custObj?.name || "",
        phone: custObj?.phone || "",
        ordersCount: c.count,
        totalSpent: roundMoney(c.total || 0),
        outstandingBalance: custBalanceMap.get(cIdStr) || 0,
      };
    });

    // Dealership-wise sales comparison
    const dealershipSalesComparison: DealershipSalesItem[] = dealerships.map((d) => {
      const did = String(d._id);
      const dSales = dealershipSalesMap.get(did)?.sales || 0;
      const dCount = dealershipSalesMap.get(did)?.count || 0;
      const share = currentPeriodGrossSales > 0 ? roundMoney((dSales / currentPeriodGrossSales) * 100) : 0;
      return {
        dealershipId: did,
        dealershipName: d.name,
        dealershipCode: d.code,
        sales: dSales,
        ordersCount: dCount,
        sharePercentage: share,
      };
    });

    const salesTimeline: SalesTimelinePoint[] = Array.from(timelineMap.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([date, val]) => ({
        date,
        label: date,
        sales: val.sales,
        ordersCount: val.count,
      }));

    return {
      sales: {
        timeline: salesTimeline,
        dealershipComparison: dealershipSalesComparison,
        topProducts,
        topCustomers,
        returnsSummary: {
          totalReturnsAmount,
          returnsCount: salesReturns.length,
          refundedCash,
          creditNotesIssued,
        },
      },
      currentPeriodGrossSales,
      currentPeriodNetSales,
      currentPeriodCost,
      priorPeriodSales,
      salesGrowthPercentage,
      totalReturnsAmount,
      netSales,
      grossProfit,
      productSalesMap,
      dealershipSalesMap,
    };
  }
}
