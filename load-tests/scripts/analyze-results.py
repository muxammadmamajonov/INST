#!/usr/bin/env python3
"""
Analyze k6 load test results and generate performance report.
"""

import json
import sys
from pathlib import Path
from statistics import mean, median, stdev
from datetime import datetime

def analyze_json_result(filepath):
    """Parse k6 JSON output and generate report."""
    
    with open(filepath, 'r') as f:
        data = json.load(f)
    
    metrics = data.get('metrics', {})
    
    print(f"\n{'='*60}")
    print(f"Load Test Analysis Report")
    print(f"Generated: {datetime.now().isoformat()}")
    print(f"{'='*60}\n")
    
    # Extract latency metrics
    if 'http_req_duration' in metrics:
        samples = metrics['http_req_duration'].get('values', [])
        if samples:
            print("HTTP Request Duration:")
            print(f"  Min:    {min(samples):.2f} ms")
            print(f"  Max:    {max(samples):.2f} ms")
            print(f"  Mean:   {mean(samples):.2f} ms")
            print(f"  Median: {median(samples):.2f} ms")
            if len(samples) > 1:
                print(f"  StdDev: {stdev(samples):.2f} ms")
            
            # Calculate percentiles
            sorted_samples = sorted(samples)
            p50 = sorted_samples[int(len(sorted_samples) * 0.50)]
            p95 = sorted_samples[int(len(sorted_samples) * 0.95)]
            p99 = sorted_samples[int(len(sorted_samples) * 0.99)]
            print(f"  P50:    {p50:.2f} ms")
            print(f"  P95:    {p95:.2f} ms")
            print(f"  P99:    {p99:.2f} ms")
            
            # Check against thresholds
            print(f"\n  Threshold Check:")
            if p99 < 500:
                print(f"    ✓ P99 < 500ms (actual: {p99:.2f}ms)")
            else:
                print(f"    ✗ P99 >= 500ms (actual: {p99:.2f}ms) [FAIL]")
            print()
    
    # Extract success metrics
    for metric_name in ['http_req_failed', 'http_reqs']:
        if metric_name in metrics:
            values = metrics[metric_name].get('values', [])
            if values:
                print(f"{metric_name}: {values[-1] if values else 'N/A'}")
    
    # Extract custom metrics
    for metric_name in ['payment_latency', 'webhook_latency', 'rls_query_latency', 'cron_latency']:
        if metric_name in metrics:
            samples = metrics[metric_name].get('values', [])
            if samples:
                print(f"\n{metric_name}:")
                print(f"  Count:  {len(samples)}")
                print(f"  Min:    {min(samples):.2f} ms")
                print(f"  Max:    {max(samples):.2f} ms")
                print(f"  Mean:   {mean(samples):.2f} ms")
                if len(samples) > 1:
                    sorted_s = sorted(samples)
                    p99 = sorted_s[int(len(sorted_s) * 0.99)]
                    print(f"  P99:    {p99:.2f} ms")
    
    # Success/error rates
    for metric_name in ['payment_success', 'webhook_success', 'rls_query_success', 'cron_success']:
        if metric_name in metrics:
            value = metrics[metric_name].get('value', 'N/A')
            print(f"\n{metric_name}: {value}")
    
    # Error counts
    for metric_name in ['payment_errors', 'webhook_errors', 'rls_query_errors', 'cron_errors', 'isolation_violations', 'duplicate_reminders']:
        if metric_name in metrics:
            value = metrics[metric_name].get('value', 0)
            if value > 0:
                print(f"{metric_name}: {value}")
    
    print(f"\n{'='*60}")

if __name__ == '__main__':
    if len(sys.argv) < 2:
        print("Usage: analyze-results.py <result.json> [result2.json ...]")
        sys.exit(1)
    
    for result_file in sys.argv[1:]:
        filepath = Path(result_file)
        if not filepath.exists():
            print(f"Error: {result_file} not found")
            continue
        
        analyze_json_result(filepath)
