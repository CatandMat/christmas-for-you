// 在这里修改网页祝福、主要场景颜色和设备档位。
export const config = {
  title: 'Merry Christmas, My Love',
  //subtitle: '世界上有无数棵圣诞树，但这一棵，只为你点亮。',
  giftLabel: '打开你的圣诞礼物 ♡',
  loveMessage: 'I Love You',
  rotationSeconds: 20,
  introSeconds: 6.8,
  tree: {
    height: 5.88,
    radius: 2.46,
    base: 0.33,
    turns: 7,
    silver: '#ccdfff',
    champagne: '#ffd59e',
    blush: '#f4b5cb',
  },
  quality: {
    desktop: { particles: 46000, ring: 10600, stars: 2850, snow: 820, dpr: 1.5, bloom: 0.43 },
    mobile: { particles: 24000, ring: 5100, stars: 1500, snow: 435, dpr: 1.20, bloom: 0.32 },
    low: { particles: 14000, ring: 2800, stars: 800, snow: 220, dpr: 0.9, bloom: 0.23 },
  },
};
