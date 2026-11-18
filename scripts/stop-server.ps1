# 8000번 포트(FastAPI 서버)를 잡고 있는 프로세스와 reload 하위 프로세스를 모두 종료
$port = 8000
$pids = @(Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique)
# 이 프로젝트의 uvicorn 프로세스도 포함 (포트를 못 잡은 채 남은 것까지)
$pids += Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like "*Generative_AI_Project*uvicorn*" } | Select-Object -ExpandProperty ProcessId
$pids = $pids | Where-Object { $_ } | Sort-Object -Unique

foreach ($p in $pids) {
  # 하위 프로세스(--reload 작업 프로세스) 먼저 종료
  Get-CimInstance Win32_Process -Filter "ParentProcessId=$p" -ErrorAction SilentlyContinue |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
  Stop-Process -Id $p -Force -ErrorAction SilentlyContinue
}

Start-Sleep -Milliseconds 500
if (Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue) {
  Write-Host "[stop-server] $port 포트가 아직 사용 중입니다." -ForegroundColor Red
  exit 1
}
Write-Host "[stop-server] $port 포트 정리 완료 ($($pids.Count)개 프로세스 종료)"
