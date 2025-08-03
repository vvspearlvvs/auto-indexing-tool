const xlsx = require("xlsx");
const request = require("request");
const { google } = require("googleapis");
const key = require("./service_account.json");

// ✅ 1. 엑셀 파일 로드 & URL 리스트 추출
function getUrlListFromExcel(filePath) {
  const workbook = xlsx.readFile(filePath); // 엑셀 파일 읽기
  const sheetName = workbook.SheetNames[0]; // 첫 번째 시트 사용
  const sheet = workbook.Sheets[sheetName];

  // A열에서 URL 리스트 추출 (A2부터 끝까지)
  const urlList = [];
  const range = xlsx.utils.decode_range(sheet["!ref"]);

  for (let row = 1; row <= range.e.r; row++) {
    // 1부터 시작 (A2부터)
    const cellAddress = xlsx.utils.encode_cell({ c: 0, r: row }); // A열(row)
    const cell = sheet[cellAddress];
    if (cell && cell.v) {
      urlList.push(cell.v); // URL 추가
    }
  }
  return urlList;
}

// ✅ 2. Google Indexing API 인증 및 요청 실행
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms)); // 대기 함수 추가

async function requestIndexingWithDelay(urlList) {
  const jwtClient = new google.auth.JWT(
    key.client_email,
    null,
    key.private_key,
    ["https://www.googleapis.com/auth/indexing"],
    null
  );

  const tokens = await new Promise((resolve, reject) => {
    jwtClient.authorize((err, tokens) => {
      if (err) reject(err);
      else resolve(tokens);
    });
  });

  let failedUrls = [];

  for (let i = 0; i < urlList.length; i++) {
    const url = urlList[i];

    let options = {
      url: "https://indexing.googleapis.com/v3/urlNotifications:publish",
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      auth: { bearer: tokens.access_token },
      json: {
        url: url,
        type: "URL_UPDATED",
      },
    };

    try {
      const response = await request(options);
      console.log(`✅ 성공 (${i + 1}/${urlList.length}): ${url}`);
    } catch (error) {
      console.log(`❌ 실패 (${i + 1}/${urlList.length}): ${url}`);
      failedUrls.push(url);
    }

    await delay(100); // 대기 후 다음 요청 실행 (Rate Limit 방지)
  }

  console.log("\n🎯 [실패한 URL 목록]");
  if (failedUrls.length > 0) {
    failedUrls.forEach((failedUrl) => console.log(failedUrl));
  } else {
    console.log("✅ 모든 요청이 성공적으로 처리되었습니다!");
  }
}

// ✅ 3. 실행 (엑셀 파일에서 URL 가져와서 요청)
const filePath = "./indexing_url.xlsx"; // ✅ 엑셀 파일 경로 (현재 폴더에 위치)
const urlList = getUrlListFromExcel(filePath);
console.log(`📢 총 ${urlList.length}개의 URL을 색인 요청합니다.`);
requestIndexingWithDelay(urlList);