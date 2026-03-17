import http from 'k6/http';
import { sleep, check } from 'k6';

export const options = {
  vus: 5,          // 50 concurrent users
  duration: '1m',   // run for 1 minute
};

export default function () {
  const payload = JSON.stringify({
    payrollPeriod: "Dec21 Jan20 - A - DBTI2026",
    expenseType: "Tax Shield",
    items: [
      {
        type: "Departmental",
        profitCenter: "ASD",
        vatCode: "IT3",
        itemName: "RF - Delivery Charges",
        itemDetails: "k6 Load Test",
        vatableSales: 500
      }
    ]
  });

  const res = http.post(
    'https://test.techignitebusiness.com:7010/api/v1/expense/create',
    payload,
    {
      headers: {
        'Content-Type': 'application/json',
        // 🔥 Add auth token if required
        // 'Authorization': 'Bearer YOUR_TOKEN'
      },
    }
  );

  check(res, {
    'status is 200': (r) => r.status === 200,
    'response time < 2000ms': (r) => r.timings.duration < 2000,
  });

  sleep(1);
}