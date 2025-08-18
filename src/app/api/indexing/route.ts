import { NextRequest, NextResponse } from 'next/server';
import { google } from 'googleapis';
import * as xlsx from 'xlsx';

// Google Indexing API 인증 및 요청 실행
async function requestIndexingWithDelay(urlList: string[], serviceAccountKey: any, onProgress?: (progress: any) => void) {
  let tokens;
  
  // OAuth 2.0 클라이언트 ID 형식인지 확인
  if (serviceAccountKey.installed) {
    // OAuth 2.0 클라이언트 ID 형식은 지원하지 않음
    throw new Error('❌ OAuth 2.0 클라이언트 ID 형식은 지원하지 않습니다.\n\n올바른 서비스 계정 키를 사용해주세요:\n1. Google Cloud Console → IAM 및 관리 → 서비스 계정\n2. 서비스 계정 → 키 → 새 키 만들기 → JSON\n3. 다운로드된 JSON 파일을 업로드해주세요.');
  } else if (!serviceAccountKey.client_email || !serviceAccountKey.private_key) {
    // 서비스 계정 키 형식이지만 필수 필드가 없는 경우
    throw new Error('❌ 서비스 계정 키 형식이 올바르지 않습니다.\n\nclient_email과 private_key 필드가 포함된 서비스 계정 키 JSON 파일을 사용해주세요.');
  } else {
    // 서비스 계정 키 형식 처리
    const jwtClient = new google.auth.JWT({
      email: serviceAccountKey.client_email,
      key: serviceAccountKey.private_key,
      scopes: ["https://www.googleapis.com/auth/indexing"],
    });

    tokens = await jwtClient.authorize();
  }

  const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
  let failedUrls: string[] = [];
  let successUrls: string[] = [];

  for (let i = 0; i < urlList.length; i++) {
    const url = urlList[i];
    const currentProgress = i + 1;
    const totalProgress = urlList.length;

    // 진행상황 업데이트
    if (onProgress) {
      onProgress({
        current: currentProgress,
        total: totalProgress,
        url: url,
        status: 'processing'
      });
    }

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
        if (onProgress) {
          onProgress({
            current: currentProgress,
            total: totalProgress,
            url: url,
            status: 'success'
          });
        }
      } else {
        // 실패 시 상세한 에러 정보 로깅
        const errorText = await response.text();
        console.error(`Indexing API 실패 - URL: ${url}, Status: ${response.status}, Response: ${errorText}`);
        failedUrls.push(url);
        if (onProgress) {
          onProgress({
            current: currentProgress,
            total: totalProgress,
            url: url,
            status: 'failed'
          });
        }
      }
    } catch (error) {
      // 네트워크 오류 등 예외 상황 로깅
      console.error(`Indexing API 네트워크 오류 - URL: ${url}, Error:`, error);
      failedUrls.push(url);
      if (onProgress) {
        onProgress({
          current: currentProgress,
          total: totalProgress,
          url: url,
          status: 'failed'
        });
      }
    }

    await delay(100); // Rate Limit 방지
  }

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
  try {
    const formData = await request.formData();
    const file = formData.get('file') as File;
    const serviceAccountFile = formData.get('serviceAccountFile') as File;

    if (!file || !serviceAccountFile) {
      return NextResponse.json(
        { error: '엑셀 파일과 서비스 계정 JSON 파일이 필요합니다.' },
        { status: 400 }
      );
    }

    // 서비스 계정 JSON 파일 파싱
    let serviceAccountKey;
    try {
      const serviceAccountBuffer = Buffer.from(await serviceAccountFile.arrayBuffer());
      const serviceAccountText = serviceAccountBuffer.toString('utf-8');
      serviceAccountKey = JSON.parse(serviceAccountText);
    } catch (error) {
      return NextResponse.json(
        { error: '서비스 계정 JSON 파일 형식이 올바르지 않습니다.' },
        { status: 400 }
      );
    }

    // 엑셀 파일 처리
    const buffer = Buffer.from(await file.arrayBuffer());
    const urlList = getUrlListFromExcel(buffer);

    if (urlList.length === 0) {
      return NextResponse.json(
        { error: '엑셀 파일에서 URL을 찾을 수 없습니다.' },
        { status: 400 }
      );
    }

    // Google Indexing API 호출
    const result = await requestIndexingWithDelay(urlList, serviceAccountKey);

    return NextResponse.json({
      message: '인덱싱 요청이 완료되었습니다.',
      totalUrls: urlList.length,
      successCount: result.successUrls.length,
      failedCount: result.failedUrls.length,
      successUrls: result.successUrls,
      failedUrls: result.failedUrls,
    });

  } catch (error) {
    console.error('Indexing API Error:', error);
    return NextResponse.json(
      { error: '서버 오류가 발생했습니다.' },
      { status: 500 }
    );
  }
} 