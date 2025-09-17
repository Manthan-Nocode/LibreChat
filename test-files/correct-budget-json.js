// This is the CORRECT JSON format for budget creation
// Copy and paste this exact structure into Postman

const correctBudgetJSON = {
    "department": "Computer Science",
    "budgetPeriod": "monthly",
    "period": {
        "start": "2025-09-01T00:00:00.000Z",
        "end": "2025-09-30T23:59:59.999Z",
        "month": 9,
        "year": 2025
    },
    "allocations": {
        "premium": 40000,
        "costOptimized": 35000,
        "emergency": 25000,
        "total": 100000
    },
    "limits": {
        "dailyAPILimit": 1000,
        "monthlyAPILimit": 31000
    },
    "alerts": {
        "lowBudgetThreshold": 10000,
        "highUsageThreshold": 80
    },
    "notes": "Q3 Budget Allocation for Computer Science Department"
};

console.log('Copy this EXACT JSON into Postman:');
console.log(JSON.stringify(correctBudgetJSON, null, 2));

// Also show the minified version for easy copying
console.log('\nMinified version (copy this line):');
console.log(JSON.stringify(correctBudgetJSON));