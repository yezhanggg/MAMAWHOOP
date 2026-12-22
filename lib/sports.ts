/** Whoop sport names -> Chinese. Unknown sports fall back to the original name. */
const SPORTS: Record<string, string> = {
  activity: "活动",
  walking: "散步",
  running: "跑步",
  cycling: "骑车",
  hikingrucking: "爬山徒步",
  hiking: "爬山徒步",
  swimming: "游泳",
  yoga: "瑜伽",
  hotyoga: "热瑜伽",
  pilates: "普拉提",
  taichi: "太极",
  dance: "跳舞",
  stretching: "拉伸",
  meditation: "冥想",
  weightlifting: "力量训练",
  powerlifting: "力量训练",
  strengthtrainer: "力量训练",
  functionalfitness: "体能训练",
  hiit: "高强度训练",
  elliptical: "椭圆机",
  stairmaster: "爬楼机",
  stairs: "爬楼梯",
  rowing: "划船",
  spin: "动感单车",
  assaultbike: "风阻单车",
  mountainbiking: "山地骑行",
  golf: "高尔夫",
  tennis: "网球",
  tabletennis: "乒乓球",
  badminton: "羽毛球",
  pickleball: "匹克球",
  basketball: "篮球",
  volleyball: "排球",
  soccer: "足球",
  boxing: "拳击",
  martialarts: "武术",
  barre: "芭蕾塑形",
  jumpingrope: "跳绳",
  skiing: "滑雪",
  crosscountryskiing: "越野滑雪",
  snowboarding: "单板滑雪",
  iceskating: "滑冰",
  kayaking: "皮划艇",
  paddleboarding: "桨板",
  gardening: "园艺",
  yardwork: "园艺",
  caddying: "球童",
  dogwalking: "遛狗",
  babywearing: "带孩子",
  cooking: "做饭",
  cleaning: "打扫",
  commuting: "通勤",
  manuallabor: "体力劳动",
  massagetherapy: "按摩",
  sauna: "桑拿",
  icebath: "冰浴",
  breathwork: "呼吸练习",
  other: "其他运动",
};

export function sportName(raw: string, en = false): string {
  if (en) {
    // "hiking/rucking" -> "Hiking / Rucking", "functional-fitness" -> "Functional Fitness"
    return raw
      .replace(/[-_]+/g, " ")
      .replace(/\s*\/\s*/g, " / ")
      .replace(/\b[a-z]/g, (c) => c.toUpperCase());
  }
  const key = raw.toLowerCase().replace(/[^a-z]/g, "");
  return SPORTS[key] ?? raw;
}
