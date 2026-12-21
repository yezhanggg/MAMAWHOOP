import type { Metadata } from "next";

export const metadata: Metadata = { title: "隐私政策 Privacy Policy" };

export default function Privacy() {
  return (
    <main className="page prose">
      <h1>隐私政策</h1>
      <p>
        本网站是一个家庭自用的 WHOOP 数据查看页面。它只读取登录者本人的 WHOOP
        数据（恢复、睡眠、活动量、运动记录和名字），用中文显示给本人看。
      </p>
      <p>
        数据不会保存在我们的服务器或任何数据库里，不会出售，也不会分享给任何第三方。登录凭证加密后只保存在您自己手机浏览器的
        Cookie 里。点页面底部的「退出登录」即可删除；您也可以随时在 WHOOP 应用里取消授权。
      </p>

      <h1>Privacy Policy</h1>
      <p>
        This site is a private, family-use viewer for WHOOP data. It reads only the signed-in member&apos;s own WHOOP
        data (recovery, sleep, strain, workouts and first name) in order to show it to that member in Chinese.
      </p>
      <p>
        No data is stored on our servers or in any database, and nothing is sold or shared with third parties. The
        sign-in tokens are kept encrypted in a cookie in the member&apos;s own browser. Tapping 退出登录 (log out) at
        the bottom of the page deletes it, and access can be revoked at any time in the WHOOP app.
      </p>
      <p>
        <a href="/">← 返回</a>
      </p>
    </main>
  );
}
