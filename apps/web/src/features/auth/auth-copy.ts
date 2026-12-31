export type Mode = "login" | "signup" | "verify" | "forgot" | "reset";
export const copy: Record<Mode, { title: string; description: string; button: string }> = {
  login: {
    title: "欢迎回到 Few",
    description: "你的衣物与灵感，都在这里。",
    button: "进入我的衣橱",
  },
  signup: { title: "开启你的私人衣橱", description: "从认识已有的衣物开始。", button: "创建衣橱" },
  verify: {
    title: "去邮箱里看一眼",
    description: "打开验证邮件中的链接，即可开启衣橱。",
    button: "重新发送验证邮件",
  },
  forgot: {
    title: "找回你的密码",
    description: "输入注册邮箱，我们会发送重置链接。",
    button: "发送重置链接",
  },
  reset: { title: "设置新密码", description: "为你的私人衣橱换一把钥匙。", button: "保存新密码" },
};
