// 电商商家工作台本地演示数据（支持 localStorage 持久化与一键重置，零门槛人人秒懂）

export interface RetailProduct {
  id: string
  sku: string
  name: string
  category: '音频耳机' | '键鼠外设' | '移动电源' | '显示设备'
  price: number
  stock: number
  sales7d: number
  status: '库存告急' | '正常在售'
  discountTag?: string
  image?: string
}

export interface RetailOrder {
  id: string
  customerName: string
  vipLevel: '黑金 VIP' | '黄金会员' | '普通会员'
  productName: string
  amount: number
  logisticsStatus: '卡滞 72h' | '卡滞 52h' | '申请退款' | '派送中' | '已签收'
  city: string
  createdAt: string
}

export interface RetailCampaign {
  id: string
  name: string
  category: string
  threshold: number
  discount: number
  perUserLimit: number
  budget: number
  stackableWithVip: boolean
  notifyChannel: '短信' | '站内信' | '微信服务通知'
  status: '进行中' | '待开始'
}

export const INITIAL_PRODUCTS: RetailProduct[] = [
  { id: 'p1', sku: 'SKU-HP-01', name: '星河降噪耳机 Pro', category: '音频耳机', price: 899, stock: 12, sales7d: 184, status: '库存告急', discountTag: '热销爆款', image: '/images/prod-headphones.jpg' },
  { id: 'p2', sku: 'SKU-KB-02', name: '极光三模机械键盘', category: '键鼠外设', price: 499, stock: 8, sales7d: 132, status: '库存告急', discountTag: '满减适用', image: '/images/prod-keyboard.jpg' },
  { id: 'p3', sku: 'SKU-PB-03', name: '磁吸快充移动电源 10000mAh', category: '移动电源', price: 169, stock: 5, sales7d: 268, status: '库存告急', image: '/images/prod-powerbank.jpg' },
  { id: 'p4', sku: 'SKU-MN-04', name: '4K 便携护眼副屏 15.6寸', category: '显示设备', price: 1299, stock: 64, sales7d: 45, status: '正常在售', image: '/images/prod-monitor.jpg' },
  { id: 'p5', sku: 'SKU-HP-05', name: '开放式运动蓝牙耳机 Air', category: '音频耳机', price: 399, stock: 142, sales7d: 96, status: '正常在售', image: '/images/prod-headphones.jpg' },
  { id: 'p6', sku: 'SKU-MS-06', name: '轻量人体工学无线鼠标', category: '键鼠外设', price: 249, stock: 88, sales7d: 74, status: '正常在售', image: '/images/prod-keyboard.jpg' },
]

export const INITIAL_ORDERS: RetailOrder[] = [
  { id: 'ORD-2026-8842', customerName: '林知夏', vipLevel: '黑金 VIP', productName: '星河降噪耳机 Pro', amount: 899, logisticsStatus: '卡滞 72h', city: '杭州', createdAt: '3 天前' },
  { id: 'ORD-2026-8839', customerName: '陈默', vipLevel: '黄金会员', productName: '极光三模机械键盘', amount: 499, logisticsStatus: '申请退款', city: '上海', createdAt: '2 天前' },
  { id: 'ORD-2026-8831', customerName: '苏念', vipLevel: '普通会员', productName: '磁吸快充移动电源 10000mAh', amount: 169, logisticsStatus: '卡滞 52h', city: '北京', createdAt: '2 天前' },
  { id: 'ORD-2026-8824', customerName: '周明', vipLevel: '黑金 VIP', productName: '4K 便携护眼副屏 15.6寸', amount: 1299, logisticsStatus: '派送中', city: '深圳', createdAt: '昨天' },
  { id: 'ORD-2026-8818', customerName: '陆屿', vipLevel: '黄金会员', productName: '开放式运动蓝牙耳机 Air', amount: 399, logisticsStatus: '已签收', city: '成都', createdAt: '昨天' },
  { id: 'ORD-2026-8805', customerName: '许晴', vipLevel: '普通会员', productName: '轻量人体工学无线鼠标', amount: 249, logisticsStatus: '已签收', city: '南京', createdAt: '3 天前' },
]

export const INITIAL_CAMPAIGNS: RetailCampaign[] = [
  {
    id: 'cmp-1',
    name: '开学季键鼠满减专场',
    category: '键鼠外设',
    threshold: 200,
    discount: 30,
    perUserLimit: 1,
    budget: 20000,
    stackableWithVip: true,
    notifyChannel: '站内信',
    status: '进行中',
  },
]

const KEY_PRODUCTS = 'wa_retail_products_v1'
const KEY_ORDERS = 'wa_retail_orders_v1'
const KEY_CAMPAIGNS = 'wa_retail_campaigns_v1'

export function loadProducts(): RetailProduct[] {
  try {
    const raw = localStorage.getItem(KEY_PRODUCTS)
    if (!raw) return structuredClone(INITIAL_PRODUCTS)
    const parsed = JSON.parse(raw) as RetailProduct[]
    const imgById = new Map(INITIAL_PRODUCTS.map((p) => [p.id, p.image]))
    return parsed.map((p) => (p.image ? p : { ...p, image: imgById.get(p.id) }))
  } catch {
    return structuredClone(INITIAL_PRODUCTS)
  }
}

export function saveProducts(list: RetailProduct[]): void {
  try {
    localStorage.setItem(KEY_PRODUCTS, JSON.stringify(list))
  } catch {
    // 忽略
  }
}

export function loadOrders(): RetailOrder[] {
  try {
    const raw = localStorage.getItem(KEY_ORDERS)
    return raw ? (JSON.parse(raw) as RetailOrder[]) : structuredClone(INITIAL_ORDERS)
  } catch {
    return structuredClone(INITIAL_ORDERS)
  }
}

export function loadCampaigns(): RetailCampaign[] {
  try {
    const raw = localStorage.getItem(KEY_CAMPAIGNS)
    return raw ? (JSON.parse(raw) as RetailCampaign[]) : structuredClone(INITIAL_CAMPAIGNS)
  } catch {
    return structuredClone(INITIAL_CAMPAIGNS)
  }
}

export function saveCampaigns(list: RetailCampaign[]): void {
  try {
    localStorage.setItem(KEY_CAMPAIGNS, JSON.stringify(list))
  } catch {
    // 忽略
  }
}

export function resetRetailData(): void {
  try {
    localStorage.removeItem(KEY_PRODUCTS)
    localStorage.removeItem(KEY_ORDERS)
    localStorage.removeItem(KEY_CAMPAIGNS)
  } catch {
    // 忽略
  }
}
