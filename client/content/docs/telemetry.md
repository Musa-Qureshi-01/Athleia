# Telemetry

Telemetry groups observations by equipment, sensor channel and origin. Maintenance can compare the latest reading with earlier readings from the same origin.

## Import observations

With operations write access, open **Telemetry** and select equipment. Choose an existing channel or use **Add sensor channel** to record the sensor key and unit. Under **Import observations**, enter a JSON array with up to 100 events. This example uses a simulated measurement.

```json
[
  {
    "source_event_key": "demo-reader-001",
    "origin": "simulated",
    "observed_at": "2025-01-01T00:00:00Z",
    "value": 12.5
  }
]
```

Use a stable source key for each event, a timestamp with time zone and values in the channel unit. Select **Simulated measurements** to check this example. Live, historical and simulated series appear separately.

## Check the latest reading

In [Maintenance](/docs/maintenance), select the channel and origin, then **Check latest observation**. You need at least 13 observations. The calculation uses up to 120 previous readings and compares the newest value with their median using the median absolute deviation.

A flat baseline has no usable spread. An anomaly is a prompt to inspect the readings and source history. It provides no estimate of remaining equipment life.
