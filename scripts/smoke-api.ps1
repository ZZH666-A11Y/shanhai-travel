#Requires -Version 5.1
<#
.SYNOPSIS
Checks a seeded ShanHai Travel API. The default run only checks non-mutating routes.
.EXAMPLE
powershell -File scripts/smoke-api.ps1 -BaseUrl http://127.0.0.1:3000
.EXAMPLE
powershell -File scripts/smoke-api.ps1 -BaseUrl http://127.0.0.1:33180 -AllowTestWrites -ConfirmDisposableDatabase
.NOTES
The write run requires a loopback server backed by a disposable database and
an isolated upload directory.
It creates unique users, a comment, orders and an upload. Reset the disposable
database and upload directory when finished.
Set SMOKE_ADMIN_USERNAME and SMOKE_ADMIN_PASSWORD together to include admin checks.
Set LinkedFixtureDestinationId to test deletion protection on an isolated fixture
with a linked order and a slug starting with smoke-linked-.
#>
[CmdletBinding()]
param(
    [uri] $BaseUrl = 'http://127.0.0.1:3000',
    [switch] $AllowTestWrites,
    [switch] $ConfirmDisposableDatabase,
    [int] $LinkedFixtureDestinationId
)

$ErrorActionPreference = 'Stop'
if (-not $BaseUrl.IsAbsoluteUri -or $BaseUrl.Scheme -notin @('http', 'https') -or
    $BaseUrl.AbsolutePath -ne '/' -or $BaseUrl.UserInfo -or $BaseUrl.Query -or $BaseUrl.Fragment) {
    throw 'BaseUrl must be an HTTP(S) origin with no credentials, path, query or fragment.'
}
if ($AllowTestWrites -and (-not $ConfirmDisposableDatabase -or -not $BaseUrl.IsLoopback)) {
    throw 'Test writes require both -ConfirmDisposableDatabase and a loopback HTTP(S) origin.'
}
if ($AllowTestWrites -and ([bool]$env:SMOKE_ADMIN_USERNAME -ne [bool]$env:SMOKE_ADMIN_PASSWORD)) {
    throw 'Set both SMOKE_ADMIN_USERNAME and SMOKE_ADMIN_PASSWORD, or leave both unset.'
}

Add-Type -AssemblyName System.Net.Http
$handler = New-Object System.Net.Http.HttpClientHandler
$handler.AllowAutoRedirect = $false
$handler.UseProxy = $false
$client = New-Object System.Net.Http.HttpClient($handler)
$client.Timeout = [TimeSpan]::FromSeconds(15)
$results = New-Object 'System.Collections.Generic.List[bool]'

function Assert-Check($Condition, [string] $Message) {
    if (-not $Condition) { throw $Message }
}

function New-RouteRequest {
    param(
        [string] $Method, [string] $Path, [hashtable] $Body,
        [string] $Token, [System.Net.Http.HttpContent] $Content
    )
    $httpMethod = New-Object System.Net.Http.HttpMethod($Method)
    $request = New-Object System.Net.Http.HttpRequestMessage($httpMethod, ([uri]::new($BaseUrl, $Path)))
    if ($Token) {
        $request.Headers.Authorization = New-Object System.Net.Http.Headers.AuthenticationHeaderValue('Bearer', $Token)
    }
    if ($Body) {
        $json = ConvertTo-Json -InputObject $Body -Depth 8 -Compress
        $Content = New-Object System.Net.Http.StringContent($json, [Text.Encoding]::UTF8, 'application/json')
    }
    $request.Content = $Content
    return $request
}

function Invoke-Route {
    param(
        [string] $Method, [string] $Path, [int] $Status = 200,
        [hashtable] $Body, [string] $Token, [switch] $Html, [string] $ErrorCode,
        [System.Net.Http.HttpContent] $Content
    )
    $request = New-RouteRequest $Method $Path -Body $Body -Token $Token -Content $Content
    try {
        $response = $client.SendAsync($request).GetAwaiter().GetResult()
        try {
            Assert-Check ([int] $response.StatusCode -eq $Status) "$Method ${Path}: expected HTTP $Status, got $([int] $response.StatusCode)."
            if ($Html) {
                Assert-Check ($response.Content.Headers.ContentType.MediaType -eq 'text/html') "$Path did not return HTML."
                return
            }
            $payload = ConvertFrom-Json -InputObject ($response.Content.ReadAsStringAsync().GetAwaiter().GetResult())
            Assert-Check ($payload.ok -eq ($Status -lt 400)) "$Method $Path returned an invalid API envelope."
            if ($ErrorCode) {
                Assert-Check ($payload.code -eq $ErrorCode) "$Method ${Path}: expected API error $ErrorCode."
            }
            return $payload.data
        } finally {
            $response.Dispose()
        }
    } finally {
        $request.Dispose()
    }
}

function Test-Case([string] $Name, [scriptblock] $Check) {
    try {
        & $Check
        $results.Add($true)
        Write-Host "PASS $Name"
    } catch {
        $results.Add($false)
        Write-Host "FAIL $Name - $($_.Exception.Message)"
    }
}

function New-FileForm([byte[]] $Bytes, [string] $Name, [string] $MimeType) {
    $form = New-Object System.Net.Http.MultipartFormDataContent
    $part = [System.Net.Http.ByteArrayContent]::new($Bytes)
    $part.Headers.ContentType = [System.Net.Http.Headers.MediaTypeHeaderValue]::new($MimeType)
    $form.Add($part, 'files', $Name)
    return ,$form
}

function Test-ConcurrentPayment([string] $Path, [string] $Token) {
    $methods = @('mock-alipay', 'mock-wechat')
    $requests = foreach ($method in $methods) {
        New-RouteRequest POST "$Path/pay" -Token $Token -Body @{ payMethod = $method }
    }
    $responses = @()
    try {
        $tasks = foreach ($request in $requests) { $client.SendAsync($request) }
        $responses = foreach ($task in $tasks) { $task.GetAwaiter().GetResult() }
        $statuses = @($responses | ForEach-Object { [int] $_.StatusCode })
        Assert-Check (($statuses | Sort-Object) -join ',' -eq '200,409') "Concurrent payment returned $($statuses -join ',')."
        $winner = [array]::IndexOf($statuses, 200)
        $paid = Invoke-Route GET $Path -Token $Token
        Assert-Check ($paid.status -eq 'paid' -and $paid.pay_method -eq $methods[$winner]) 'The second payment changed the persisted payment method.'
        Invoke-Route POST "$Path/pay" -Token $Token -Body @{ payMethod = $methods[1 - $winner] } -Status 409 -ErrorCode BAD_STATUS
    } finally {
        foreach ($response in $responses) { $response.Dispose() }
        foreach ($request in $requests) { $request.Dispose() }
    }
}

function Test-PublicApi {
    Test-Case 'Database health' {
        Assert-Check ((Invoke-Route GET /api/health).db -eq 'up') 'Database is unavailable.'
    }
    Test-Case 'Home aggregate' {
        $homeData = Invoke-Route GET /api/home
        foreach ($key in 'destinations', 'guides', 'notices', 'stats', 'favorites', 'personalized') {
            Assert-Check ($homeData.PSObject.Properties.Name -contains $key) "Home response is missing $key."
        }
    }
    Test-Case 'Destination pagination and sorting' {
        $first = Invoke-Route GET '/api/destinations?page=1&pageSize=4&sort=rating'
        $second = Invoke-Route GET '/api/destinations?page=2&pageSize=4&sort=rating'
        Assert-Check ($first.items.Count -eq 4 -and $second.items.Count -gt 0 -and $first.total -eq $second.total) 'Unexpected paging metadata.'
        $firstIds = @($first.items | ForEach-Object id)
        foreach ($destination in $second.items) {
            Assert-Check ($destination.id -notin $firstIds) 'Destination appears on two pages.'
        }
        for ($i = 1; $i -lt $first.items.Count; $i++) {
            Assert-Check ([decimal] $first.items[$i - 1].rating -ge [decimal] $first.items[$i].rating) 'Destinations are out of rating order.'
        }
    }
    Test-Case 'Destination filter and detail' {
        $filtered = Invoke-Route GET '/api/destinations?region=southwest&category=nature'
        Assert-Check ($filtered.total -gt 0) 'No seed data for the destination filter.'
        foreach ($destination in $filtered.items) {
            Assert-Check ($destination.region -eq 'southwest' -and $destination.category -eq 'nature') 'Unexpected destination in filtered results.'
        }
        $detail = Invoke-Route GET "/api/destinations/$($filtered.items[0].id)"
        Assert-Check ($detail.id -eq $filtered.items[0].id -and $detail.images.Count -gt 0) 'Destination detail is incomplete.'
    }
    Test-Case 'Guides list' {
        Assert-Check ((Invoke-Route GET /api/guides).total -gt 0) 'No guide seed data.'
    }
    Test-Case 'Booking catalogue' {
        $catalogue = Invoke-Route GET /api/catalog
        foreach ($key in 'packages', 'hotels', 'rooms', 'addons', 'tickets', 'destinations') {
            Assert-Check ($catalogue.$key.Count -gt 0) "Catalogue is missing seed data for $key."
        }
    }
    Test-Case 'Trip planner' {
        $plan = Invoke-Route POST /api/ai/plan -Body @{ message = '4 days'; days = 4 }
        Assert-Check ($plan.days -eq 4 -and $plan.plans.Count -gt 0) 'Planner did not return a four-day trip suggestion.'
    }
    Test-Case 'Public posts list' {
        $posts = Invoke-Route GET /api/posts
        Assert-Check ($posts.PSObject.Properties.Name -contains 'items' -and $posts.total -ge 0) 'Posts list is missing its paging envelope.'
    }
    foreach ($path in '/api/auth/me', '/api/favorites', '/api/orders', '/api/admin/overview') {
        Test-Case "Anonymous access denied at $path" { Invoke-Route GET $path -Status 401 }
    }
    foreach ($days in 7, 30, 90) {
        Test-Case "Insights for $days days" {
            $insights = Invoke-Route GET "/api/insights/overview?range=$days"
            Assert-Check ($insights.range -eq $days -and $insights.series.Count -eq $days) 'Unexpected analytics date range.'
        }
    }
    foreach ($path in '/', '/home.html', '/destinations', '/login.html', '/admin.html', '/insights') {
        Test-Case "HTML $path" { Invoke-Route GET $path -Html }
    }
}

function Test-WriteApi {
    $runId = [guid]::NewGuid().ToString('N').Substring(0, 12)
    $ownerName = "smoke_${runId}a"
    $guestName = "smoke_${runId}b"
    $password = [guid]::NewGuid().ToString('N')
    $owner = Invoke-Route POST /api/auth/register -Body @{ username = $ownerName; password = $password }
    $guest = Invoke-Route POST /api/auth/register -Body @{ username = $guestName; password = $password }
    Assert-Check ($owner.token -and $guest.token -and $owner.user.id -ne $guest.user.id) 'Test account setup failed.'
    $catalogue = Invoke-Route GET /api/catalog
    $package = $catalogue.packages | Select-Object -First 1
    $addon = $catalogue.addons | Select-Object -First 1
    $destination = $catalogue.destinations | Select-Object -First 1
    Assert-Check ($package.id -and $addon.id -and $destination.id) 'Booking and favorite fixtures are missing.'
    Write-Host "Disposable test run $runId"

    Test-Case 'Valid login and current user' {
        $login = Invoke-Route POST /api/auth/login -Body @{ username = $ownerName; password = $password }
        Assert-Check ($login.token -and $login.user.role -eq 'user') 'Login did not return a regular user session.'
        $profile = Invoke-Route GET /api/auth/me -Token $login.token
        Assert-Check ($profile.username -eq $ownerName -and $profile.id -eq $owner.user.id) 'Session returned a different user.'
    }
    Test-Case 'Invalid password rejected' {
        Invoke-Route POST /api/auth/login -Body @{ username = $ownerName; password = "wrong-$password" } -Status 401 -ErrorCode BAD_CREDENTIALS
    }
    Test-Case 'Password change and relogin' {
        $newPassword = [guid]::NewGuid().ToString('N')
        Invoke-Route PUT /api/auth/password -Token $guest.token -Body @{ oldPassword = $password; newPassword = $newPassword }
        Invoke-Route POST /api/auth/login -Body @{ username = $guestName; password = $password } -Status 401 -ErrorCode BAD_CREDENTIALS
        Invoke-Route GET /api/auth/me -Token $guest.token -Status 401 -ErrorCode UNAUTHORIZED
        $newLogin = Invoke-Route POST /api/auth/login -Body @{ username = $guestName; password = $newPassword }
        Assert-Check ($newLogin.token -and $newLogin.user.id -eq $guest.user.id) 'The new password did not authenticate the same user.'
        $guest.token = $newLogin.token
    }
    Test-Case 'Upload a real PNG and read it back' {
        $png = [Convert]::FromBase64String('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a8ZMBCQAAAABJRU5ErkJggg==')
        $uploaded = Invoke-Route POST /api/upload -Token $owner.token -Content (New-FileForm $png "smoke-$runId.png" 'image/png')
        Assert-Check ($uploaded.urls.Count -eq 1 -and $uploaded.files[0].size -eq $png.Length) 'Upload metadata does not match the PNG.'
        $url = $uploaded.urls[0]
        Assert-Check ($url -match '^/uploads/[0-9a-f-]+\.png$') 'Uploaded file URL does not match the expected path.'
        $downloaded = $client.GetByteArrayAsync([uri]::new($BaseUrl, $url)).GetAwaiter().GetResult()
        Assert-Check ([Convert]::ToBase64String($downloaded) -eq [Convert]::ToBase64String($png)) 'Downloaded PNG does not match the original.'
    }
    Test-Case 'Reject an unsupported text upload' {
        $file = New-FileForm ([Text.Encoding]::UTF8.GetBytes('travel notes')) "smoke-$runId.txt" 'text/plain'
        Invoke-Route POST /api/upload -Token $owner.token -Content $file -Status 400 -ErrorCode BAD_FILE_TYPE
    }
    Test-Case 'User statistics' {
        Assert-Check ((Invoke-Route GET /api/me/stats -Token $owner.token).byStatus) 'Order status statistics are missing.'
    }
    Test-Case 'Regular user cannot access admin overview' {
        Invoke-Route GET /api/admin/overview -Token $owner.token -Status 403
    }
    Test-Case 'Guide detail increments read count' {
        $guides = Invoke-Route GET /api/guides
        $id = $guides.items[0].id
        $first = Invoke-Route GET "/api/guides/$id"
        $second = Invoke-Route GET "/api/guides/$id"
        Assert-Check ($second.content -and $second.read_count -eq ($first.read_count + 1)) 'Guide content or read counter is invalid.'
    }
    Test-Case 'Favorite toggle and account isolation' {
        $body = @{ targetType = 'destination'; targetId = $destination.id }
        $enabled = Invoke-Route POST /api/favorites/toggle -Token $owner.token -Body $body
        Assert-Check ($enabled.favorited -eq $true) 'Favorite was not added.'
        try {
            Assert-Check ((Invoke-Route GET /api/favorites -Token $owner.token).total -eq 1) 'Favorite is missing from the owner list.'
            Assert-Check ((Invoke-Route GET /api/favorites -Token $guest.token).total -eq 0) 'Favorite leaked to another account.'
        } finally {
            $disabled = Invoke-Route POST /api/favorites/toggle -Token $owner.token -Body $body
            Assert-Check ($disabled.favorited -eq $false) 'Favorite was not removed.'
        }
    }
    Test-Case 'Post lifecycle and draft visibility' {
        $post = Invoke-Route POST /api/posts -Token $owner.token -Body @{ title = "Smoke $runId"; content = 'Disposable regression test post.'; status = 'draft'; tags = @('smoke') }
        Assert-Check ($post.id -gt 0) 'Post ID is missing.'
        $path = "/api/posts/$($post.id)"
        try {
            $draft = Invoke-Route GET $path -Token $owner.token
            Assert-Check ($draft.isOwner -and $draft.status -eq 'draft') 'Owner cannot read the draft.'
            Invoke-Route GET $path -Token $guest.token -Status 404
            Invoke-Route GET $path -Status 404
            $published = Invoke-Route PUT $path -Token $owner.token -Body @{ title = "Published $runId"; status = 'published' }
            Assert-Check ($published.status -eq 'published' -and $published.title -eq "Published $runId") 'Post update was not persisted.'
            $comment = Invoke-Route POST "$path/comments" -Token $guest.token -Body @{ content = "Comment $runId" }
            Assert-Check ($comment.id -gt 0 -and $comment.user_id -eq $guest.user.id -and $comment.content -eq "Comment $runId") 'Created comment response does not match the fixture.'
            $public = Invoke-Route GET $path
            Assert-Check ($public.images -is [array] -and $public.comments.id -contains $comment.id) 'Public post response is missing images or the created comment.'
        } finally {
            Invoke-Route DELETE $path -Token $owner.token
        }
        Invoke-Route GET $path -Status 404
    }
    Test-Case 'Order ownership, totals, mock payment and refund' {
        $body = @{
            orderType = 'package'
            destinationId = $package.destination_id
            guests = 2
            checkIn = (Get-Date).AddDays(7).ToString('yyyy-MM-dd')
            checkOut = (Get-Date).AddDays(10).ToString('yyyy-MM-dd')
            contactName = 'Smoke Test'
            contactPhone = '13800000000'
            remark = "Smoke $runId"
            items = @(
                @{ itemType = 'package'; itemId = $package.id }
                @{ itemType = 'addon'; itemId = $addon.id }
            )
        }
        $order = Invoke-Route POST /api/orders -Token $owner.token -Body $body
        Assert-Check ($order.id -gt 0 -and $order.order_no -like 'SH*' -and $order.status -eq 'pending') 'Order is missing or not pending.'
        $path = "/api/orders/$($order.id)"
        $mine = Invoke-Route GET '/api/orders?status=all' -Token $owner.token
        $theirs = Invoke-Route GET '/api/orders?status=all' -Token $guest.token
        Assert-Check ($mine.items.id -contains $order.id -and $theirs.items.id -notcontains $order.id) 'Order list ownership is incorrect.'
        Invoke-Route GET $path -Token $guest.token -Status 403
        $detail = Invoke-Route GET $path -Token $owner.token
        Assert-Check ($detail.items.Count -eq 2) 'Order is missing line items.'
        $total = [decimal] 0
        foreach ($line in $detail.items) {
            $total += [decimal] $line.unit_price * [int] $line.quantity
        }
        $catalogueTotal = 2 * [decimal] $package.price + [decimal] $addon.price
        Assert-Check ($total -eq [decimal] $detail.amount -and $total -eq $catalogueTotal -and $total -gt 0) 'Order total does not match the catalogue and line items.'
        $paid = Invoke-Route POST "$path/pay" -Token $owner.token -Body @{ payMethod = 'mock-alipay' }
        Assert-Check ($paid.status -eq 'paid' -and $paid.mock -eq $true) 'Mock payment did not mark the order paid.'
        $refunded = Invoke-Route POST "$path/cancel" -Token $owner.token
        Assert-Check ($refunded.status -eq 'refunded' -and $refunded.mock -eq $true) 'Paid order did not transition to mock refunded.'
    }
    Test-Case 'Order request key deduplication and account scope' {
        $ownerCount = (Invoke-Route GET /api/orders -Token $owner.token).total
        $guestCount = (Invoke-Route GET /api/orders -Token $guest.token).total
        $body = @{
            orderType = 'package'
            destinationId = $package.destination_id
            guests = 2
            checkIn = (Get-Date).AddDays(7).ToString('yyyy-MM-dd')
            checkOut = (Get-Date).AddDays(10).ToString('yyyy-MM-dd')
            contactName = 'Smoke Test'
            contactPhone = '13800000000'
            requestKey = [guid]::NewGuid().ToString('N')
            items = @(@{ itemType = 'package'; itemId = $package.id })
        }
        $requests = 1..2 | ForEach-Object { New-RouteRequest POST /api/orders -Token $owner.token -Body $body }
        $responses = @()
        try {
            $tasks = foreach ($request in $requests) { $client.SendAsync($request) }
            $responses = foreach ($task in $tasks) { $task.GetAwaiter().GetResult() }
            $orders = foreach ($response in $responses) {
                Assert-Check ([int] $response.StatusCode -eq 200) "Concurrent same-key order returned HTTP $([int] $response.StatusCode)."
                $result = ConvertFrom-Json -InputObject ($response.Content.ReadAsStringAsync().GetAwaiter().GetResult())
                Assert-Check ($result.ok -and $result.data.id -gt 0 -and $result.data.user_id -eq $owner.user.id) 'Concurrent order response did not return an order for the owner.'
                $result.data
            }
            Assert-Check ($orders[0].id -eq $orders[1].id -and $orders[0].order_no -eq $orders[1].order_no) 'Concurrent requests with the same key returned different orders.'
            $changed = $body.Clone()
            $changed.guests = 3
            Invoke-Route POST /api/orders -Token $owner.token -Body $changed -Status 409 -ErrorCode ORDER_REQUEST_CONFLICT
            $other = Invoke-Route POST /api/orders -Token $guest.token -Body $body
            Assert-Check ($other.id -ne $orders[0].id -and $other.user_id -eq $guest.user.id) 'Reusing the key across users did not create an independent order.'
            $ownerOrders = (Invoke-Route GET /api/orders -Token $owner.token).items
            $guestOrders = (Invoke-Route GET /api/orders -Token $guest.token).items
            Assert-Check ($ownerOrders.Count -eq ($ownerCount + 1) -and $ownerOrders.id -contains $orders[0].id -and
                $guestOrders.Count -eq ($guestCount + 1) -and $guestOrders.id -contains $other.id) 'Duplicate or cross-account orders persisted.'
        } finally {
            foreach ($response in $responses) { $response.Dispose() }
            foreach ($request in $requests) { $request.Dispose() }
        }
    }
    Test-Case 'Room upgrade, early-bird discount and concurrent mock payment' {
        $eligiblePackage = $null
        $upgrade = $null
        foreach ($candidate in $catalogue.packages) {
            $city = ($catalogue.destinations | Where-Object id -eq $candidate.destination_id).city
            $hotelIds = @($catalogue.hotels | Where-Object city -eq $city | ForEach-Object id)
            $cityRooms = @($catalogue.rooms | Where-Object { $_.hotel_id -in $hotelIds } | Sort-Object { [decimal] $_.price })
            if ($cityRooms.Count -gt 1 -and [decimal] $cityRooms[-1].price -gt [decimal] $cityRooms[0].price) {
                $eligiblePackage = $candidate
                $upgrade = $cityRooms[-1]
                $nightlyUpgrade = [decimal] $upgrade.price - [decimal] $cityRooms[0].price
                break
            }
        }
        Assert-Check $eligiblePackage 'Seed data has no package with a room upgrade.'
        $orderBody = @{
            orderType = 'package'
            destinationId = $eligiblePackage.destination_id
            guests = 2
            roomCount = 2
            checkIn = (Get-Date).AddDays(18).ToString('yyyy-MM-dd')
            checkOut = (Get-Date).AddDays(21).ToString('yyyy-MM-dd')
            contactName = 'Smoke Test'
            contactPhone = '13800000000'
            remark = "Smoke $runId early-bird"
            items = @(
                @{ itemType = 'package'; itemId = $eligiblePackage.id }
                @{ itemType = 'room'; itemId = $upgrade.id }
            )
        }
        $order = Invoke-Route POST /api/orders -Token $owner.token -Body $orderBody
        $roomLine = $order.items | Where-Object item_type -eq 'room'
        $discountLine = $order.items | Where-Object item_type -eq 'discount'
        $subtotal = 2 * [decimal] $eligiblePackage.price + 6 * $nightlyUpgrade
        $discount = [Math]::Min([decimal] 200, $subtotal)
        Assert-Check ($roomLine.quantity -eq 6 -and [decimal] $roomLine.unit_price -eq $nightlyUpgrade) 'The upgrade does not match the nightly price difference for two rooms and three nights.'
        Assert-Check ([decimal] $discountLine.subtotal -eq -$discount -and [decimal] $order.amount -eq ($subtotal - $discount)) 'Early-bird discount or order total is incorrect.'
        $path = "/api/orders/$($order.id)"
        Test-ConcurrentPayment $path $owner.token
        $refunded = Invoke-Route POST "$path/cancel" -Token $owner.token
        Assert-Check ($refunded.status -eq 'refunded') 'Concurrent payment fixture did not reach refunded status.'
    }
    if ($env:SMOKE_ADMIN_USERNAME) {
        $admin = Invoke-Route POST /api/auth/login -Body @{ username = $env:SMOKE_ADMIN_USERNAME; password = $env:SMOKE_ADMIN_PASSWORD }
        Assert-Check ($admin.token -and $admin.user.role -eq 'admin') 'Configured admin account did not return an admin session.'
        Test-Case 'Admin overview' {
            $overview = Invoke-Route GET /api/admin/overview -Token $admin.token
            Assert-Check ($overview.counts -and $overview.PSObject.Properties.Name -contains 'revenue') 'Admin overview is incomplete.'
        }
        foreach ($resource in 'users', 'destinations', 'guides', 'posts', 'notices') {
            Test-Case "Admin $resource list" {
                $listing = Invoke-Route GET "/api/admin/$resource" -Token $admin.token
                Assert-Check ($listing.PSObject.Properties.Name -contains 'items') 'Admin list is missing its items.'
            }
        }
        Test-Case 'B-06 Account status persists and controls access' {
            $path = "/api/admin/users/$($owner.user.id)"
            $listingPath = "/api/admin/users?q=$ownerName"
            Invoke-Route PUT $path -Token $admin.token -Body @{ status = 'disabled' } -Status 400 -ErrorCode BAD_STATUS
            $listed = (Invoke-Route GET $listingPath -Token $admin.token).items | Where-Object id -eq $owner.user.id
            Assert-Check ($listed.status -eq 'active') 'Rejected status changed the account.'
            try {
                Invoke-Route PUT $path -Token $admin.token -Body @{ status = 'banned' }
                $listed = (Invoke-Route GET $listingPath -Token $admin.token).items | Where-Object id -eq $owner.user.id
                Assert-Check ($listed.status -eq 'banned') 'Banned status did not persist.'
                Invoke-Route GET /api/auth/me -Token $owner.token -Status 401
                Invoke-Route POST /api/auth/login -Body @{ username = $ownerName; password = $password } -Status 403 -ErrorCode BANNED
            } finally {
                Invoke-Route PUT $path -Token $admin.token -Body @{ status = 'active' }
            }
            $listed = (Invoke-Route GET $listingPath -Token $admin.token).items | Where-Object id -eq $owner.user.id
            $login = Invoke-Route POST /api/auth/login -Body @{ username = $ownerName; password = $password }
            Assert-Check ($listed.status -eq 'active' -and $login.user.id -eq $owner.user.id) 'Reactivated user cannot log in.'
        }
        Test-Case 'Admin notice CRUD and public visibility' {
            $notice = Invoke-Route POST /api/admin/notices -Token $admin.token -Body @{ title = "Smoke $runId"; content = 'Disposable notice'; status = 'online' }
            Assert-Check ($notice.id -gt 0) 'Notice ID is missing.'
            $path = "/api/admin/notices/$($notice.id)"
            try {
                Assert-Check ((Invoke-Route GET /api/home).notices.id -contains $notice.id) 'Online notice is missing from the public home.'
                Invoke-Route PUT $path -Token $admin.token -Body @{ title = "Updated $runId"; status = 'offline' }
                $listed = (Invoke-Route GET /api/admin/notices -Token $admin.token).items | Where-Object id -eq $notice.id
                Assert-Check ($listed.status -eq 'offline' -and $listed.title -eq "Updated $runId") 'Notice update did not persist.'
                Assert-Check ((Invoke-Route GET /api/home).notices.id -notcontains $notice.id) 'Offline notice is still visible.'
            } finally {
                Invoke-Route DELETE $path -Token $admin.token
            }
            Assert-Check ((Invoke-Route GET /api/admin/notices -Token $admin.token).items.id -notcontains $notice.id) 'Deleted notice is still in the admin list.'
        }
        Test-Case 'Admin destination CRUD and public visibility' {
            $created = Invoke-Route POST /api/admin/destinations -Token $admin.token -Body @{ name = "Smoke $runId"; slug = "smoke-$runId"; status = 'online' }
            Assert-Check ($created.id -gt 0) 'Destination ID is missing.'
            $path = "/api/admin/destinations/$($created.id)"
            try {
                $publicPath = "/api/destinations/$($created.id)"
                Assert-Check ((Invoke-Route GET $publicPath).id -eq $created.id) 'Online destination detail is missing.'
                Assert-Check ((Invoke-Route GET /api/catalog).destinations.id -contains $created.id) 'Online destination is missing from the booking catalogue.'
                $updated = Invoke-Route PUT $path -Token $admin.token -Body @{ name = "Updated $runId"; status = 'offline' }
                Assert-Check ($updated.name -eq "Updated $runId" -and $updated.status -eq 'offline') 'Destination update did not persist.'
                $listed = (Invoke-Route GET /api/admin/destinations -Token $admin.token).items | Where-Object id -eq $created.id
                Assert-Check ($listed.status -eq 'offline') 'Offline destination is missing from the admin list.'
                Invoke-Route GET $publicPath -Status 404
                Assert-Check ((Invoke-Route GET /api/catalog).destinations.id -notcontains $created.id) 'Offline destination remains bookable in the catalogue.'
            } finally {
                Invoke-Route DELETE $path -Token $admin.token
            }
            Assert-Check ((Invoke-Route GET /api/admin/destinations -Token $admin.token).items.id -notcontains $created.id) 'Deleted destination is still in the admin list.'
        }
        if ($LinkedFixtureDestinationId -gt 0) {
            Test-Case 'Admin destination linked-order deletion protection' {
                $listed = (Invoke-Route GET /api/admin/destinations -Token $admin.token).items | Where-Object id -eq $LinkedFixtureDestinationId
                Assert-Check ($listed.slug -match '^smoke-linked-[a-f0-9]{12}$') 'Target is not a disposable linked fixture.'
                Invoke-Route DELETE "/api/admin/destinations/$LinkedFixtureDestinationId" -Token $admin.token -Status 409 -ErrorCode IN_USE
                Assert-Check ((Invoke-Route GET /api/admin/destinations -Token $admin.token).items.id -contains $LinkedFixtureDestinationId) 'Linked destination disappeared from the admin list.'
            }
        } else {
            Write-Host 'SKIP linked-order deletion check (provide a disposable linked fixture ID).'
        }
    } else {
        Write-Host 'SKIP privileged admin checks (SMOKE_ADMIN_USERNAME and SMOKE_ADMIN_PASSWORD are unset).'
    }
}

try {
    Test-PublicApi
    if ($AllowTestWrites) {
        try {
            Test-WriteApi
        } catch {
            $results.Add($false)
            Write-Host "FAIL Write suite setup - $($_.Exception.Message)"
        }
    } else {
        Write-Host 'SKIP write suite (requires a disposable loopback environment and explicit opt-in).'
    }
} finally {
    $client.Dispose()
}
$failed = @($results | Where-Object { -not $_ }).Count
Write-Host "TOTAL=$($results.Count) PASS=$($results.Count - $failed) FAIL=$failed"
if ($failed) { exit 1 }
exit 0
