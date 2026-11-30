import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const catalog = JSON.parse(await readFile(path.join(root, "public", "data", "materials.json"), "utf8"));
const now = Date.now();
const q = (value) => value == null ? "NULL" : `'${String(value).replaceAll("'", "''")}'`;
const num = (value) => value == null ? "NULL" : String(Number(value));
const ext = (sourcePath) => path.extname(sourcePath).toLowerCase() || ".bin";
const previews = new Map([
  ["cet-4-1639", "/previews/cet4-real-1.png"],
  ["cet-6-423", "/previews/cet6-real-1.png"],
  ["cet-4-1227", "/previews/cet4-predict-01.png"],
  ["cet-6-32", "/previews/cet6-predict-01.png"],
]);

const statements = [];
for (let offset = 0; offset < catalog.items.length; offset += 100) {
  const values = catalog.items.slice(offset, offset + 100).map((item) => {
    const r2Key = `materials/${item.id}${ext(item.relativePath)}`;
    const questionCount = item.id === "cet-4-1639" ? 7 : item.id === "cet-6-423" ? 8 : 0;
    return `(${q(item.id)},${q(item.exam)},${q(item.category)},${q(item.title)},${num(item.year)},${q(item.format)},${q(item.relativePath)},${q(r2Key)},${q(previews.get(item.id) ?? null)},${num(item.size)},${questionCount},${q(previews.has(item.id) ? "preview" : "member")},'indexed',${now})`;
  });
  statements.push(`INSERT OR IGNORE INTO materials (id,exam,category,title,year,format,source_path,r2_key,preview_path,size_bytes,question_count,access_level,status,created_at) VALUES\n${values.join(",\n")};`);
}

const sets = [
  ["cet4-2025-12-listening-1", "cet-4-1639", "2025年12月四级真题·第一套", "听力理解", "CET-4", 2025, "真题"],
  ["cet6-2025-12-listening-1", "cet-6-423", "2025年12月六级真题·第一套", "听力理解", "CET-6", 2025, "真题"],
];
statements.push(`INSERT OR IGNORE INTO question_sets (id,material_id,title,section,exam,year,paper_type,created_at) VALUES\n${sets.map((set) => `(${set.slice(0, 7).map(q).join(",")},${now})`).join(",\n")};`);

const questions = [
  ["c4-202512-l-01", "cet4-2025-12-listening-1", "Where was the black cat found?", "B", "The cat was found curled up under the engine cover of a man's car.", 1, ["At the gate of a grade school in Kent.", "Under the engine cover of a man's car.", "Inside the car of David King's neighbour.", "Outside the office of a charity foundation."]],
  ["c4-202512-l-02", "cet4-2025-12-listening-1", "What do we learn about the cat at the end of the news report?", "C", "The rescued cat was placed in the care of a UK charity.", 2, ["It was reunited with its owner.", "It was injured during the rescue.", "It was placed in the care of a UK charity.", "It became the rescuer's grandson's pet."]],
  ["c4-202512-l-03", "cet4-2025-12-listening-1", "What will Fayetteville witness in less than a month?", "B", "Fayetteville will host the opening of the Special Olympics Spring Games.", 3, ["The 100th anniversary of a sports team.", "The opening of the Special Olympics Spring Games.", "An important political event.", "The 100th anniversary of a Methodist church."]],
  ["c4-202512-l-04", "cet4-2025-12-listening-1", "What did Benjamin Kowalczyk say is rewarding to see?", "D", "He found it rewarding to see athletes with special needs triumph.", 4, ["Volunteers signing up for the event.", "Children enjoying the games.", "Organizers devoting their time.", "Athletes with special needs triumphing."]],
  ["c4-202512-l-05", "cet4-2025-12-listening-1", "What has a German supermarket been ordered to do?", "C", "The court ordered it to destroy the imitation chocolate rabbits.", 5, ["Compensate a Swiss chocolate maker.", "Change the wrapping of its products.", "Destroy its imitation chocolate rabbits.", "Defend itself in another court."]],
  ["c4-202512-l-06", "cet4-2025-12-listening-1", "What did Switzerland's highest court suggest could be done with the chocolate?", "A", "The court suggested that the chocolate could be reused in other products.", 6, ["Reuse it in other products.", "Resell it at a cheaper price.", "Reshape it into other animals.", "Rewrap it as a budget product."]],
  ["c4-202512-l-07", "cet4-2025-12-listening-1", "Why did the court overturn the earlier ruling?", "C", "The court found that the similar appearance could confuse consumers.", 7, ["To be fair to German supermarkets.", "To protect chocolate retailers.", "To prevent consumer confusion.", "To boost the chocolate industry."]],
  ["c6-202512-l-01", "cet6-2025-12-listening-1", "What do we learn about the man?", "A", "The conversation says he had a distinguished career in the foreign service.", 1, ["He had a distinguished career in the foreign service.", "He served as ambassador to Winopia.", "He was trained as an electrical engineer.", "He craved media attention."]],
  ["c6-202512-l-02", "cet6-2025-12-listening-1", "What is the government of Winopia probably undergoing?", "D", "The discussion indicates a crisis of legitimacy in Winopia's government.", 2, ["A cabinet reshuffle.", "An economic reform.", "A political reorientation.", "A crisis of legitimacy."]],
  ["c6-202512-l-03", "cet6-2025-12-listening-1", "How does one get a career in foreign relations according to the man?", "C", "He explains that people can enter foreign relations through different paths.", 3, ["Everyone follows similar career stories.", "Practising diplomacy is a prerequisite.", "Different people can take different paths.", "A law degree is mandatory."]],
  ["c6-202512-l-04", "cet6-2025-12-listening-1", "What do the speakers mainly discuss at the end?", "A", "They discuss the key skills required to be a diplomat.", 4, ["The key skills required of a diplomat.", "How an expert diplomat is made.", "Diplomatic rhetoric and discourse.", "The contributions of famous diplomats."]],
  ["c6-202512-l-05", "cet6-2025-12-listening-1", "Why does the man suggest they call it a day?", "B", "He suggests stopping because both of them are tired.", 5, ["They have finished all the work.", "They are both tired.", "They will meet a client tomorrow.", "They have made no progress for months."]],
  ["c6-202512-l-06", "cet6-2025-12-listening-1", "What does the woman say is a little tough?", "B", "She says spending two months on the same contract is a little tough.", 6, ["Getting insufficient support from the board.", "Spending two months on the same contract.", "Making no progress for two months.", "Keeping the man concentrated."]],
  ["c6-202512-l-07", "cet6-2025-12-listening-1", "What does the woman think about finishing by next week?", "D", "She considers the idea unrealistic or delusional.", 7, ["It is unprofessional.", "It is encouraging.", "It is outstanding.", "It is delusional."]],
  ["c6-202512-l-08", "cet6-2025-12-listening-1", "What does the entire managerial hierarchy want?", "C", "Management wants the project implemented ahead of schedule.", 8, ["Fewer corrections to the contract.", "More support from the board.", "The project implemented early.", "The contract aligned with a template."]],
];
statements.push(`INSERT OR IGNORE INTO questions (id,set_id,type,stem,answer,explanation,difficulty,position,source_page,created_at) VALUES\n${questions.map((item) => `(${q(item[0])},${q(item[1])},'single',${q(item[2])},${q(item[3])},${q(item[4])},2,${item[5]},1,${now})`).join(",\n")};`);
const labels = ["A", "B", "C", "D"];
const optionValues = questions.flatMap((item) => item[6].map((content, index) => `(${q(item[0])},${q(labels[index])},${q(content)},${index + 1})`));
statements.push(`INSERT OR IGNORE INTO question_options (question_id,label,content,position) VALUES\n${optionValues.join(",\n")};`);

const words = [
  ["abandon", "/əˈbændən/", "v. 遗弃；离开；放弃；终止"], ["ability", "/əˈbɪləti/", "n. 能力；才能"],
  ["able", "/ˈeɪbl/", "adj. 有能力的；能干的"], ["abnormal", "/æbˈnɔːrml/", "adj. 反常的；不规则的"],
  ["aboard", "/əˈbɔːrd/", "adv. 在船、飞机或火车上"], ["about", "/əˈbaʊt/", "prep. 关于；在……周围"],
  ["above", "/əˈbʌv/", "prep. 在……上方；超过"], ["abroad", "/əˈbrɔːd/", "adv. 在国外；到海外"],
  ["absence", "/ˈæbsəns/", "n. 缺乏；缺席；不在"], ["absent", "/ˈæbsənt/", "adj. 缺席的；心不在焉的"],
  ["absolute", "/ˈæbsəluːt/", "adj. 绝对的；完全的"], ["absolutely", "/ˈæbsəluːtli/", "adv. 绝对地；完全地"],
  ["absorb", "/əbˈzɔːrb/", "v. 吸收；使全神贯注"], ["abstract", "/ˈæbstrækt/", "adj. 抽象的；n. 摘要"],
  ["abundant", "/əˈbʌndənt/", "adj. 丰富的；充裕的"], ["abuse", "/əˈbjuːs/", "n./v. 滥用；虐待"],
  ["academic", "/ˌækəˈdemɪk/", "adj. 学术的；学院的"], ["academy", "/əˈkædəmi/", "n. 学院；研究院"],
  ["accelerate", "/əkˈseləreɪt/", "v. 加速；促进"], ["acceleration", "/əkˌseləˈreɪʃn/", "n. 加速；加速度"],
];
const wordValues = ["CET-4", "CET-6"].flatMap((exam) => words.map((word, index) => `(${q(`${exam.toLowerCase()}-${word[0]}`)},${q(exam)},${q(word[0])},${q(word[1])},${q(word[2])},'',${100 - index},NULL)`));
statements.push(`INSERT OR IGNORE INTO vocabulary (id,exam,word,phonetic,meaning,example,frequency,source_material_id) VALUES\n${wordValues.join(",\n")};`);

const sql = `${statements.join("\n--> statement-breakpoint\n")}\n--> statement-breakpoint\nPRAGMA optimize;\n`;
await writeFile(path.join(root, "drizzle", "0001_cettong_seed.sql"), sql, "utf8");

const journalPath = path.join(root, "drizzle", "meta", "_journal.json");
const journal = JSON.parse(await readFile(journalPath, "utf8"));
if (!journal.entries.some((entry) => entry.tag === "0001_cettong_seed")) {
  journal.entries.push({ idx: 1, version: "6", when: now, tag: "0001_cettong_seed", breakpoints: true });
  await writeFile(journalPath, `${JSON.stringify(journal, null, 2)}\n`, "utf8");
}
console.log(`Generated D1 seed: ${catalog.items.length} materials, ${questions.length} verified questions, ${wordValues.length} words.`);
