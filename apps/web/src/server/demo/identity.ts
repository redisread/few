// 固定保留身份，不以客户端提供的邮箱或 userId 决定演示权限。
export const DEMO_USER_ID = "77474b34-12ba-4bd2-a084-b8c700cb3e43";
export const DEMO_EMAIL = "palette-test@palette.jiahongw.com";
export const isDemoUser = (id: string) => id === DEMO_USER_ID;
