"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { Upload, FileSpreadsheet, Settings, CheckCircle, XCircle, Loader2, Play, Square, AlertCircle, HelpCircle } from "lucide-react";

interface IndexingResult {
  message: string;
  totalUrls: number;
  successCount: number;
  failedCount: number;
  successUrls: string[];
  failedUrls: string[];
}

interface ProgressEvent {
  type: 'start' | 'progress' | 'complete' | 'error';
  current?: number;
  total?: number;
  url?: string;
  status?: 'processing' | 'success' | 'failed';
  message: string;
  totalUrls?: number;
  successCount?: number;
  failedCount?: number;
  successUrls?: string[];
  failedUrls?: string[];
}

export default function Home() {
  const [file, setFile] = useState<File | null>(null);
  const [serviceAccountFile, setServiceAccountFile] = useState<File | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [result, setResult] = useState<IndexingResult | null>(null);
  const [progress, setProgress] = useState<ProgressEvent[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [showHelpDialog, setShowHelpDialog] = useState(false);
  const { toast } = useToast();

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (selectedFile && selectedFile.type === "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet") {
      setFile(selectedFile);
      toast({
        title: "파일 업로드 완료",
        description: `${selectedFile.name} 파일이 선택되었습니다.`,
      });
    } else {
      toast({
        title: "파일 형식 오류",
        description: "Excel 파일(.xlsx)만 업로드 가능합니다.",
        variant: "destructive",
      });
    }
  };

    const handleServiceAccountFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (selectedFile && selectedFile.type === "application/json") {
      // JSON 파일 내용을 읽어서 형식 검증
      const reader = new FileReader();
      reader.onload = (event) => {
        try {
          const jsonContent = JSON.parse(event.target?.result as string);
          
          // OAuth 2.0 클라이언트 ID 형식인지 확인
          if (jsonContent.installed) {
            toast({
              title: "❌ OAuth 2.0 클라이언트 ID 형식",
              description: "이 형식은 지원하지 않습니다. 서비스 계정 키를 사용해주세요. 도움말 버튼(?)을 클릭하여 올바른 설정 방법을 확인하세요.",
              variant: "destructive",
            });
            setServiceAccountFile(null);
            return;
          }
          
          // 서비스 계정 키 형식인지 확인
          if (!jsonContent.client_email || !jsonContent.private_key) {
            toast({
              title: "❌ 잘못된 서비스 계정 키",
              description: "client_email과 private_key 필드가 포함된 서비스 계정 키 JSON 파일을 사용해주세요. 도움말 버튼(?)을 클릭하여 올바른 설정 방법을 확인하세요.",
              variant: "destructive",
            });
            setServiceAccountFile(null);
            return;
          }
          
          // 올바른 형식인 경우
          setServiceAccountFile(selectedFile);
          toast({
            title: "✅ 서비스 계정 파일 업로드 완료",
            description: `${selectedFile.name} 파일이 올바른 형식입니다.`,
          });
          
        } catch (error) {
          toast({
            title: "❌ JSON 형식 오류",
            description: "올바른 JSON 형식의 파일을 업로드해주세요.",
            variant: "destructive",
          });
          setServiceAccountFile(null);
        }
      };
      reader.readAsText(selectedFile);
    } else {
      toast({
        title: "파일 형식 오류",
        description: "JSON 파일(.json)만 업로드 가능합니다.",
        variant: "destructive",
      });
    }
  };



  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!file || !serviceAccountFile) {
      toast({
        title: "입력 오류",
        description: "엑셀 파일과 서비스 계정 JSON 파일을 모두 업로드해주세요.",
        variant: "destructive",
      });
      return;
    }

    setIsLoading(true);
    setIsStreaming(true);
    setResult(null);
    setProgress([]);

    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("serviceAccountFile", serviceAccountFile);

      const response = await fetch("/api/indexing/stream", {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        throw new Error('서버 오류가 발생했습니다.');
      }

      const reader = response.body?.getReader();
      if (!reader) {
        throw new Error('응답을 읽을 수 없습니다.');
      }

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = new TextDecoder().decode(value);
        const lines = chunk.split('\n');

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            try {
              const data = JSON.parse(line.slice(6));
              
                             if (data.error) {
                 toast({
                   title: "오류 발생",
                   description: data.error,
                   variant: "destructive",
                 });
                 break;
               }

               if (data.type === 'error') {
                 toast({
                   title: "인증 오류",
                   description: data.message,
                   variant: "destructive",
                 });
                 break;
               }

              setProgress(prev => [...prev, data]);

              if (data.type === 'complete') {
                setResult({
                  message: data.message,
                  totalUrls: data.totalUrls,
                  successCount: data.successCount,
                  failedCount: data.failedCount,
                  successUrls: data.successUrls,
                  failedUrls: data.failedUrls,
                });
                toast({
                  title: "인덱싱 완료",
                  description: `${data.successCount}개 성공, ${data.failedCount}개 실패`,
                });
              }
            } catch (error) {
              console.error('JSON 파싱 오류:', error);
            }
          }
        }
      }
    } catch (error) {
      toast({
        title: "네트워크 오류",
        description: "서버와의 연결에 실패했습니다.",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
      setIsStreaming(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 p-4">
      <div className="max-w-4xl mx-auto">
        <div className="text-center mb-8">
          <h1 className="text-4xl font-bold text-gray-900 mb-2">
            Google Indexing 자동화 도구
          </h1>
          <p className="text-gray-600">
            엑셀 파일의 URL들을 Google 검색에 자동으로 인덱싱 요청합니다
          </p>
        </div>

                 <div className="grid gap-6 lg:grid-cols-3">
           {/* 입력 폼 */}
           <Card className="lg:col-span-1">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Settings className="w-5 h-5" />
                설정
              </CardTitle>
              <CardDescription>
                엑셀 파일과 Google 서비스 계정 정보를 입력하세요
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit} className="space-y-4">
                {/* 파일 업로드 */}
                <div className="space-y-2">
                  <Label htmlFor="file">엑셀 파일 (.xlsx)</Label>
                  <div className="flex items-center gap-2">
                    <Input
                      id="file"
                      type="file"
                      accept=".xlsx"
                      onChange={handleFileChange}
                      className="flex-1"
                    />
                    <FileSpreadsheet className="w-5 h-5 text-gray-400" />
                  </div>
                  {file && (
                    <p className="text-sm text-green-600 flex items-center gap-1">
                      <CheckCircle className="w-4 h-4" />
                      {file.name}
                    </p>
                  )}
                </div>

                                 {/* 서비스 계정 JSON 파일 */}
                   <div className="space-y-2">
                     <div className="flex items-center gap-2">
                       <Label htmlFor="serviceAccountFile">서비스 계정 JSON 파일</Label>
                       <Dialog open={showHelpDialog} onOpenChange={setShowHelpDialog}>
                         <DialogTrigger asChild>
                           <button type="button" className="text-blue-600 hover:text-blue-800">
                             <HelpCircle className="w-4 h-4" />
                           </button>
                         </DialogTrigger>
                         <DialogContent className="max-w-md">
                           <DialogHeader>
                             <DialogTitle className="flex items-center gap-2">
                               <AlertCircle className="w-5 h-5 text-red-500" />
                               서비스 계정 키 설정 방법
                             </DialogTitle>
                             <DialogDescription>
                               올바른 서비스 계정 키를 생성하는 방법을 안내합니다.
                             </DialogDescription>
                           </DialogHeader>
                           <div className="space-y-4 text-sm">
                             <div>
                               <h4 className="font-semibold text-green-600 mb-2">✅ 올바른 형식 (서비스 계정 키)</h4>
                               <ul className="space-y-1 text-gray-600">
                                 <li>• Google Cloud Console → IAM 및 관리 → 서비스 계정</li>
                                 <li>• 서비스 계정 선택 → 키 → 새 키 만들기 → JSON</li>
                                 <li>• client_email과 private_key 필드 포함</li>
                               </ul>
                             </div>
                             <div>
                               <h4 className="font-semibold text-red-600 mb-2">❌ 지원하지 않는 형식</h4>
                               <ul className="space-y-1 text-gray-600">
                                 <li>• OAuth 2.0 클라이언트 ID</li>
                                 <li>• 웹 애플리케이션 클라이언트 ID</li>
                                 <li>• installed 객체가 포함된 JSON</li>
                               </ul>
                             </div>
                             <div className="bg-yellow-50 p-3 rounded-lg">
                               <p className="text-yellow-800 text-xs">
                                 <strong>참고:</strong> Indexing API는 서비스 계정 키만 지원합니다.
                               </p>
                             </div>
                           </div>
                         </DialogContent>
                       </Dialog>
                     </div>
                     <div className="flex items-center gap-2">
                       <Input
                         id="serviceAccountFile"
                         type="file"
                         accept=".json"
                         onChange={handleServiceAccountFileChange}
                         className="flex-1"
                       />
                       <Settings className="w-5 h-5 text-gray-400" />
                     </div>
                     {serviceAccountFile && (
                       <p className="text-sm text-green-600 flex items-center gap-1">
                         <CheckCircle className="w-4 h-4" />
                         {serviceAccountFile.name}
                       </p>
                     )}
                   </div>




                                 <Button 
                   type="submit" 
                   className="w-full" 
                   disabled={isLoading || !file || !serviceAccountFile}
                 >
                   {isLoading ? (
                     <>
                       <Square className="w-4 h-4 mr-2" />
                       중지
                     </>
                   ) : (
                     <>
                       <Play className="w-4 h-4 mr-2" />
                       인덱싱 요청 시작
                     </>
                   )}
                 </Button>
              </form>
            </CardContent>
          </Card>

                     {/* 진행상황 및 결과 표시 */}
           <div className="space-y-6 lg:col-span-2">
             {/* 진행상황 */}
             {isStreaming && (
               <Card>
                 <CardHeader>
                   <CardTitle className="flex items-center gap-2">
                     <Loader2 className="w-5 h-5 animate-spin" />
                     진행상황
                   </CardTitle>
                   <CardDescription>
                     실시간으로 인덱싱 진행상황을 확인하세요
                   </CardDescription>
                 </CardHeader>
                 <CardContent>
                   <div className="space-y-2 max-h-80 overflow-y-auto">
                     {progress.map((event, index) => (
                       <div key={index} className="text-sm p-2 rounded border">
                         {event.type === 'start' && (
                           <div className="text-blue-600">
                             🚀 {event.message}
                           </div>
                         )}
                         {event.type === 'progress' && (
                           <div className={`space-y-1 ${
                             event.status === 'success' ? 'text-green-600' :
                             event.status === 'failed' ? 'text-red-600' : 'text-blue-600'
                           }`}>
                             <div className="flex items-center gap-2">
                               <span className="text-xs bg-gray-100 px-2 py-1 rounded">
                                 {event.current}/{event.total}
                               </span>
                               <span className="truncate">{event.url}</span>
                               <span>
                                 {event.status === 'success' ? '✅' : 
                                  event.status === 'failed' ? '❌' : '⏳'}
                               </span>
                             </div>
                             {event.status === 'failed' && event.message && (
                               <div className="text-xs bg-red-50 p-2 rounded border-l-2 border-red-300">
                                 {event.message}
                               </div>
                             )}
                           </div>
                         )}
                         {event.type === 'complete' && (
                           <div className="text-green-600 font-semibold">
                             ✅ {event.message}
                           </div>
                         )}
                         {event.type === 'error' && (
                           <div className="text-red-600 font-semibold whitespace-pre-line">
                             {event.message}
                           </div>
                         )}
                       </div>
                     ))}
                   </div>
                 </CardContent>
               </Card>
             )}

             {/* 결과 표시 */}
             <Card>
               <CardHeader>
                 <CardTitle className="flex items-center gap-2">
                   <CheckCircle className="w-5 h-5" />
                   결과
                 </CardTitle>
                 <CardDescription>
                   인덱싱 요청 결과를 확인하세요
                 </CardDescription>
               </CardHeader>
               <CardContent>
                 {result ? (
                   <div className="space-y-4">
                     <div className="grid grid-cols-2 gap-4">
                       <div className="text-center p-3 bg-green-50 rounded-lg">
                         <div className="text-2xl font-bold text-green-600">{result.successCount}</div>
                         <div className="text-sm text-green-600">성공</div>
                       </div>
                       <div className="text-center p-3 bg-red-50 rounded-lg">
                         <div className="text-2xl font-bold text-red-600">{result.failedCount}</div>
                         <div className="text-sm text-red-600">실패</div>
                       </div>
                     </div>

                     <div className="text-sm text-gray-600">
                       총 {result.totalUrls}개 URL 중 {result.successCount}개 성공
                     </div>

                     {result.failedUrls.length > 0 && (
                       <div className="space-y-2">
                         <Label className="text-red-600">실패한 URL들:</Label>
                         <div className="max-h-40 overflow-y-auto space-y-1">
                           {result.failedUrls.map((url, index) => (
                             <div key={index} className="text-xs text-red-600 bg-red-50 p-2 rounded">
                               {url}
                             </div>
                           ))}
                         </div>
                       </div>
                     )}
                   </div>
                 ) : (
                   <div className="text-center text-gray-500 py-8">
                     <Upload className="w-12 h-12 mx-auto mb-4 text-gray-300" />
                     <p>인덱싱 요청을 시작하면 결과가 여기에 표시됩니다.</p>
                   </div>
                 )}
               </CardContent>
             </Card>
           </div>
        </div>

        {/* 사용법 안내 */}
        <Card className="mt-6">
          <CardHeader>
            <CardTitle>사용법</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
                             <div>
                 <h4 className="font-semibold mb-2">1. Google 서비스 계정 설정</h4>
                 <ul className="text-sm text-gray-600 space-y-1">
                   <li>• Google Cloud Console에서 서비스 계정 생성</li>
                   <li>• Indexing API 활성화</li>
                   <li>• 서비스 계정 키 JSON 파일 다운로드</li>
                   <li>• OAuth 2.0 클라이언트 ID는 지원하지 않음</li>
                   <li>• client_email과 private_key 필드가 포함된 파일 필요</li>
                   <li>• 도움말 버튼(?)을 클릭하여 상세한 설정 방법 확인</li>
                 </ul>
               </div>
              <div>
                <h4 className="font-semibold mb-2">2. 엑셀 파일 준비</h4>
                <ul className="text-sm text-gray-600 space-y-1">
                  <li>• A열에 인덱싱할 URL들을 입력</li>
                  <li>• 첫 번째 행은 헤더로 사용 (A1은 무시)</li>
                  <li>• A2부터 URL 목록 시작</li>
                </ul>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
