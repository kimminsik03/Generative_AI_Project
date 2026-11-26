
$uri = "https://www.superbin.co.kr/_api/location?filter=%7B%22is_shown_user%22:%22is:1%22,%22region_1%22:%22is:%EC%84%9C%EC%9A%B8%ED%8A%B9%EB%B3%84%EC%8B%9C%22%7D"

$response = Invoke-RestMethod -Uri $uri

$locations = $response.list

$locations | ConvertTo-Json -Depth 10 | Set-Content -Encoding utf8 ".\data_collection\seoul_locations.json"

Write-Host "수집 완료: $($locations.Count)개 장소"
