~~~json
{
  "id": "payment-validation",
  "kind": "business",
  "title": "Payment validation",
  "summary": "Determine whether the available balance covers a payment.",
  "aliases": ["insufficient funds", "overdraft"],
  "related": [],
  "sources": [{"path":"validator.js","symbol":"canPay","sha256":"b9ab08554dfe80bb37ffd5c425f64c8023d277da1ca3cc69d8a7c1b266605de5"}]
}
~~~

# Payment validation

## Eligibility

In validator.js, canPay requires a positive amount. An amount equal to the available balance qualifies.

## Overdraft exception

Insufficient funds block a payment unless overdraftEnabled is true. The positive amount check still applies.
