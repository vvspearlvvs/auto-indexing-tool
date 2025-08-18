import { NextRequest } from 'next/server';
import { google } from 'googleapis';
import * as xlsx from 'xlsx';

// Google Indexing API 인증 및 요청 실행 (실시간 진행상황 포함)
async function requestIndexingWithProgress(urlList: string[], serviceAccountKey: any, sendProgress: (data: any) => void) {
  let tokens;
  
  // OAuth 2.0 클라이언트 ID 형식인지 확인
  if (serviceAccountKey.installed) {
    // OAuth 2.0 클라이언트 ID 형식은 지원하지 않음
    sendProgress({
      type: 'error',
      message: '❌ OAuth 2.0 클라이언트 ID 형식은 지원하지 않습니다.\n\n올바른 서비스 계정 키를 사용해주세요:\n1. Google Cloud Console → IAM 및 관리 → 서비스 계정\n2. 서비스 계정 → 키 → 새 키 만들기 → JSON\n3. 다운로드된 JSON 파일을 업로드해주세요.'
    });
    return { successUrls: [], failedUrls: [] };
  } else if (!serviceAccountKey.client_email || !serviceAccountKey.private_key) {
    // 서비스 계정 키 형식이지만 필수 필드가 없는 경우
    sendProgress({
      type: 'error',
      message: '❌ 서비스 계정 키 형식이 올바르지 않습니다.\n\nclient_email과 private_key 필드가 포함된 서비스 계정 키 JSON 파일을 사용해주세요.'
    });
    return { successUrls: [], failedUrls: [] };
  } else {
    // 서비스 계정 키 형식 처리
    console.log(`🔐 인증 시작 - 서비스 계정: ${serviceAccountKey.client_email}`);
    
    const jwtClient = new google.auth.JWT({
      email: serviceAccountKey.client_email,
      key: serviceAccountKey.private_key,
      scopes: ["https://www.googleapis.com/auth/indexing"],
    });

    try {
      tokens = await jwtClient.authorize();
      console.log(`✅ 인증 성공 - 토큰 획득 완료`);
    } catch (authError) {
      console.error(`❌ 인증 실패:`, authError);
      sendProgress({
        type: 'error',
        message: `❌ 서비스 계정 인증 실패: ${authError instanceof Error ? authError.message : '알 수 없는 오류'}`
      });
      return { successUrls: [], failedUrls: [] };
    }
  }

  const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
  let failedUrls: string[] = [];
  let successUrls: string[] = [];

  // 시작 메시지
  console.log(`🚀 Indexing API 요청 시작 - 총 ${urlList.length}개 URL`);
  sendProgress({
    type: 'start',
    total: urlList.length,
    message: '인덱싱 요청을 시작합니다...'
  });

  for (let i = 0; i < urlList.length; i++) {
    const url = urlList[i];
    const currentProgress = i + 1;
    const totalProgress = urlList.length;

    // 진행상황 업데이트
    sendProgress({
      type: 'progress',
      current: currentProgress,
      total: totalProgress,
      url: url,
      status: 'processing',
      message: `${currentProgress}/${totalProgress} - ${url} 처리 중...`
    });

    const options = {
      url: "https://indexing.googleapis.com/v3/urlNotifications:publish",
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${(tokens as any).access_token}`,
      },
      json: {
        url: url,
        type: "URL_UPDATED",
      },
    };

    try {
      console.log(`🔐 API 요청 - URL: ${url}, 토큰: ${(tokens as any).access_token.substring(0, 20)}...`);
      
      const response = await fetch(options.url, {
        method: options.method,
        headers: options.headers,
        body: JSON.stringify(options.json),
      });

      if (response.ok) {
        successUrls.push(url);
        sendProgress({
          type: 'progress',
          current: currentProgress,
          total: totalProgress,
          url: url,
          status: 'success',
          message: `✅ ${currentProgress}/${totalProgress} - ${url} 성공`
        });
      } else {
        // 실패 시 상세한 에러 정보 로깅
        const errorText = await response.text();
        console.error(`Indexing API 실패 - URL: ${url}, Status: ${response.status}, Response: ${errorText}`);
        
        // 401 에러인 경우 권한 문제 안내
        if (response.status === 401) {
          console.error(`🔐 권한 문제 감지 - 서비스 계정에 Indexing API 권한이 필요합니다.`);
          console.error(`💡 해결 방법: Google Cloud Console → IAM 및 관리 → 서비스 계정 → 권한 → API 관리자 역할 추가`);
        }
        
        failedUrls.push(url);
        sendProgress({
          type: 'progress',
          current: currentProgress,
          total: totalProgress,
          url: url,
          status: 'failed',
          message: `❌ ${currentProgress}/${totalProgress} - ${url} 실패 (${response.status}: ${errorText})`
        });
      }
    } catch (error) {
      // 네트워크 오류 등 예외 상황 로깅
      console.error(`Indexing API 네트워크 오류 - URL: ${url}, Error:`, error);
      
      failedUrls.push(url);
      sendProgress({
        type: 'progress',
        current: currentProgress,
        total: totalProgress,
        url: url,
        status: 'failed',
        message: `❌ ${currentProgress}/${totalProgress} - ${url} 네트워크 오류: ${error instanceof Error ? error.message : '알 수 없는 오류'}`
      });
    }

    await delay(100); // Rate Limit 방지
  }

  // 완료 메시지
  console.log(`✅ Indexing API 요청 완료 - 성공: ${successUrls.length}개, 실패: ${failedUrls.length}개`);
  if (failedUrls.length > 0) {
    console.log(`❌ 실패한 URL들:`, failedUrls);
  }
  sendProgress({
    type: 'complete',
    totalUrls: urlList.length,
    successCount: successUrls.length,
    failedCount: failedUrls.length,
    successUrls: successUrls,
    failedUrls: failedUrls,
    message: '인덱싱 요청이 완료되었습니다.'
  });

  return { successUrls, failedUrls };
}

// 엑셀 파일에서 URL 리스트 추출
function getUrlListFromExcel(buffer: Buffer) {
  const workbook = xlsx.read(buffer, { type: 'buffer' });
  
  // '테이블' 시트 찾기
  const targetSheetName = '테이블';
  if (!workbook.SheetNames.includes(targetSheetName)) {
    throw new Error(`'${targetSheetName}' 시트를 찾을 수 없습니다. 사용 가능한 시트: ${workbook.SheetNames.join(', ')}`);
  }
  
  const sheet = workbook.Sheets[targetSheetName];
  const urlList: string[] = [];
  
  // 첫 번째 행에서 'URL' 컬럼의 위치 찾기
  const range = xlsx.utils.decode_range(sheet["!ref"]);
  let urlColumnIndex = -1;
  
  // 헤더 행(A1부터)에서 'URL' 컬럼 찾기
  for (let col = 0; col <= range.e.c; col++) {
    const cellAddress = xlsx.utils.encode_cell({ c: col, r: 0 });
    const cell = sheet[cellAddress];
    if (cell && cell.v === 'URL') {
      urlColumnIndex = col;
      break;
    }
  }
  
  if (urlColumnIndex === -1) {
    throw new Error(`'URL' 컬럼을 찾을 수 없습니다. 헤더에 'URL' 컬럼이 있는지 확인해주세요.`);
  }
  
  // URL 컬럼에서 데이터 추출 (두 번째 행부터)
  for (let row = 1; row <= range.e.r; row++) {
    const cellAddress = xlsx.utils.encode_cell({ c: urlColumnIndex, r: row });
    const cell = sheet[cellAddress];
    if (cell && cell.v && typeof cell.v === 'string') {
      // URL 형식 검증 (https:// 또는 http://로 시작하는지 확인)
      if (cell.v.startsWith('http://') || cell.v.startsWith('https://')) {
        urlList.push(cell.v);
      }
    }
  }
  
  return urlList;
}

export async function POST(request: NextRequest) {
  const encoder = new TextEncoder();
  
  const stream = new ReadableStream({
    async start(controller) {
      try {
        const formData = await request.formData();
        const file = formData.get('file') as File;
        const serviceAccountFile = formData.get('serviceAccountFile') as File;

        if (!file || !serviceAccountFile) {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({ error: '엑셀 파일과 서비스 계정 JSON 파일이 필요합니다.' })}\n\n`));
          controller.close();
          return;
        }

        // 서비스 계정 JSON 파일 파싱
        let serviceAccountKey;
        try {
          const serviceAccountBuffer = Buffer.from(await serviceAccountFile.arrayBuffer());
          const serviceAccountText = serviceAccountBuffer.toString('utf-8');
          serviceAccountKey = JSON.parse(serviceAccountText);
        } catch (error) {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({ error: '서비스 계정 JSON 파일 형식이 올바르지 않습니다.' })}\n\n`));
          controller.close();
          return;
        }

        // 엑셀 파일 처리
        const buffer = Buffer.from(await file.arrayBuffer());
        const urlList = getUrlListFromExcel(buffer);

        if (urlList.length === 0) {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({ error: '엑셀 파일에서 URL을 찾을 수 없습니다.' })}\n\n`));
          controller.close();
          return;
        }

        // 진행상황 전송 함수
        const sendProgress = (data: any) => {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`));
        };

        // Google Indexing API 호출
        await requestIndexingWithProgress(urlList, serviceAccountKey, sendProgress);

      } catch (error) {
        console.error('Indexing API Error:', error);
        controller.enqueue(encoder.encode(`data: ${JSON.stringify({ error: '서버 오류가 발생했습니다.' })}\n\n`));
      } finally {
        controller.close();
      }
    }
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
    },
  });
} 