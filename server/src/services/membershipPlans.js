export const MEMBERSHIP_PLANS = {
    Free: { name: "Free", monthly: 0, dailyDownloads: 1, features: ["Public videos", "1 new download per day"] },
    Bronze: { name: "Bronze", monthly: 9900, dailyDownloads: 5, features: ["Public videos", "Bronze member videos", "5 new downloads per day"] },
    Silver: { name: "Silver", monthly: 19900, dailyDownloads: 15, features: ["Public videos", "Bronze and Silver member videos", "15 new downloads per day"] },
    Gold: { name: "Gold", monthly: 39900, dailyDownloads: 50, features: ["Public videos", "All membership videos", "50 new downloads per day"] },
};

export const PLAN_RANK = { Free: 0, Bronze: 1, Silver: 2, Gold: 3 };
export function hasPlanAccess(currentPlan, minimumPlan) {
    return (PLAN_RANK[currentPlan] ?? 0) >= (PLAN_RANK[minimumPlan] ?? 0);
}

export const BILLING_PERIODS = {
    monthly: { months: 1, discount: 1 },
    quarterly: { months: 3, discount: 0.9 },
    yearly: { months: 12, discount: 0.8 },
};

export function planPrice(planName, period) {
    const plan = MEMBERSHIP_PLANS[planName];
    const billing = BILLING_PERIODS[period];
    if (!plan || !billing || planName === "Free") return null;
    return Math.round(plan.monthly * billing.months * billing.discount);
}

export function addBillingMonths(date, months) {
    const result = new Date(date);
    const day = result.getDate();
    result.setDate(1);
    result.setMonth(result.getMonth() + months);
    const lastDay = new Date(result.getFullYear(), result.getMonth() + 1, 0).getDate();
    result.setDate(Math.min(day, lastDay));
    return result;
}

export function istDayKey(date = new Date()) {
    const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(date);
    const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
    return `${values.year}-${values.month}-${values.day}`;
}
