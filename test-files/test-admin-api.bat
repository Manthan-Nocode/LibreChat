@echo off
echo Testing University Admin API with manthantiwari@zohomail.in
echo.

REM Get login token first
echo Getting login token...
curl -X POST http://localhost:3080/api/auth/login ^
  -H "Content-Type: application/json" ^
  -d "{\"email\":\"manthantiwari@zohomail.in\",\"password\":\"admin123\"}" ^
  -c cookies.txt

echo.
echo.

REM Test admin dashboard
echo Testing admin dashboard...
curl -X GET http://localhost:3080/api/university/admin/dashboard ^
  -H "Content-Type: application/json" ^
  -b cookies.txt

echo.
echo.

REM Test users endpoint
echo Testing users endpoint...
curl -X GET http://localhost:3080/api/university/admin/users ^
  -H "Content-Type: application/json" ^
  -b cookies.txt

echo.
echo.

REM Test departments endpoint
echo Testing departments endpoint...
curl -X GET http://localhost:3080/api/university/admin/departments ^
  -H "Content-Type: application/json" ^
  -b cookies.txt

echo.
echo.

REM Clean up
del cookies.txt

pause