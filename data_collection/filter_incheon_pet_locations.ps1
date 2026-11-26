
$inputPath = ".\data_collection\incheon_locations.json"
$outputPath = ".\data_collection\incheon_pet_locations.json"

$locations = Get-Content $inputPath -Raw | ConvertFrom-Json

$petLocations = @(
    $locations | Where-Object {
        $_.input_wastes -contains "투명 페트"
    }
)

$petLocations | ConvertTo-Json -Depth 10 | Set-Content -Encoding utf8 $outputPath

Write-Host "전체 장소: $($locations.Count)개"
Write-Host "투명 페트 취급 장소: $($petLocations.Count)개"
Write-Host "저장 파일: $outputPath"
