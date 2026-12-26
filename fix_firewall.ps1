
# This script adds Windows Firewall rules to allow Local AirDrop to work
# Run this script as Administrator

$appName = "Local AirDrop"
$backendPort = 9000
$frontendPort = 5173

Write-Host "Adding Firewall Rules for $appName..." -ForegroundColor Cyan

# Remove existing rules to avoid duplicates
Remove-NetFirewallRule -DisplayName "$appName Backend" -ErrorAction SilentlyContinue
Remove-NetFirewallRule -DisplayName "$appName Frontend" -ErrorAction SilentlyContinue

# Add Backend Rule
New-NetFirewallRule -DisplayName "$appName Backend" `
    -Direction Inbound `
    -LocalPort $backendPort `
    -Protocol TCP `
    -Action Allow `
    -Profile Private

if ($?) {
    Write-Host "Allowed Port $backendPort (Backend) - OK" -ForegroundColor Green
} else {
    Write-Host "Failed to allow Port $backendPort (Backend)" -ForegroundColor Red
}

# Add Frontend Rule
New-NetFirewallRule -DisplayName "$appName Frontend" `
    -Direction Inbound `
    -LocalPort $frontendPort `
    -Protocol TCP `
    -Action Allow `
    -Profile Private

if ($?) {
    Write-Host "Allowed Port $frontendPort (Frontend) - OK" -ForegroundColor Green
} else {
    Write-Host "Failed to allow Port $frontendPort (Frontend)" -ForegroundColor Red
}

Write-Host "`nDone! Please restart the application and try again." -ForegroundColor Cyan
Read-Host "Press Enter to exit"
