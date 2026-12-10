export default function RegisteredLearners({ total, lastCountAt }: { total: number | null; lastCountAt?: number }) {
  return <p className="registered-learners" title="已注册账号总数"><span aria-hidden="true">↗</span> 已有 <b>{total === null ? "—" : total.toLocaleString("zh-CN")}</b> 位同学加入 CET通{total === null ? <small>正在读取人数</small> : lastCountAt ? <small>截至 {new Date(lastCountAt).toLocaleString("zh-CN", { timeZone:"Asia/Shanghai", month:"numeric", day:"numeric", hour:"2-digit", minute:"2-digit" })}</small> : null}</p>;
}
