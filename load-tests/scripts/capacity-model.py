#!/usr/bin/env python3
"""
Capacity modeling: Estimate infrastructure needs for target user count.
Based on load test baselines and observed resource consumption.
"""

import json
import sys
from pathlib import Path

class CapacityModel:
    def __init__(self):
        # Baseline measurements from load tests
        # Measured on MacBook Pro M1 with 8GB Docker memory
        self.baselines = {
            'payment_rps': 100,              # Sustained RPS for baseline test
            'payment_p99_ms': 180,           # P99 latency at baseline
            'payment_memory_mb': 150,        # App memory per 100 RPS
            'payment_cpu_percent': 20,       # CPU% per 100 RPS (4-core machine)
            'payment_db_connections': 50,    # DB connections at baseline
            
            'webhook_rps': 100,
            'webhook_p99_ms': 95,
            'webhook_memory_mb': 140,
            'webhook_cpu_percent': 15,
            
            'query_concurrent': 1000,
            'query_p99_ms': 35,
            'query_memory_mb': 120,
            'query_db_connections': 100,
        }
        
        # Target: 10M active users
        self.target_users = 10_000_000
        
        # Activity assumptions
        self.assumptions = {
            'daily_active_rate': 0.10,           # 10% DAU from total users
            'concurrent_payment_rate': 0.001,    # 0.1% doing payments at any time
            'avg_payment_rps': 5,                # ~5 payments/sec per 10k users
            'webhook_multiplier': 2,             # 2 webhooks per payment
            'query_to_payment_ratio': 100,       # 100 queries per payment
            'concurrent_user_sessions': 0.05,    # 5% concurrent sessions
        }
    
    def calculate_peak_load(self):
        """Calculate peak concurrent load."""
        daily_active = self.target_users * self.assumptions['daily_active_rate']
        concurrent_users = daily_active * self.assumptions['concurrent_user_sessions']
        
        # Peak payment RPS
        peak_payment_rps = (daily_active / 100_000) * 100  # ~1000 RPS at peak
        
        # Webhook RPS
        webhook_rps = peak_payment_rps * self.assumptions['webhook_multiplier']
        
        # Concurrent queries
        concurrent_queries = concurrent_users * self.assumptions['query_to_payment_ratio']
        
        return {
            'daily_active_users': daily_active,
            'concurrent_users': concurrent_users,
            'peak_payment_rps': peak_payment_rps,
            'webhook_rps': webhook_rps,
            'concurrent_queries': concurrent_queries,
        }
    
    def estimate_resources(self):
        """Estimate infrastructure resources needed."""
        load = self.calculate_peak_load()
        
        # App instances (based on payment RPS)
        rps_per_instance = 100  # Baseline capacity
        app_instances = max(2, int(load['peak_payment_rps'] / rps_per_instance))
        app_memory_total = app_instances * self.baselines['payment_memory_mb']
        
        # Database connections
        # Each app instance uses ~50 connections at baseline
        # At peak, with 10x higher load
        db_connections = app_instances * self.baselines['payment_db_connections'] * 2
        db_pool_size = min(500, db_connections)
        db_instances = max(1, int(db_connections / 500))
        
        # Redis cache
        # Estimate: ~1KB per cached item, cache hit rate 90%
        # At 1000 queries/sec, cache 10% of results
        redis_memory_gb = (load['concurrent_queries'] / 1000) * 0.5  # 0.5GB per 1000 queries
        redis_memory_gb = max(2, min(128, redis_memory_gb))
        
        # CPU estimation
        # App processes: ~20% per 100 RPS
        cpu_cores_app = (load['peak_payment_rps'] / 100) * 0.25 * app_instances
        
        # Database: Postgres typically uses 1-2 cores per 1000 connections
        cpu_cores_db = max(2, int(db_connections / 1000))
        
        cpu_cores_total = cpu_cores_app + cpu_cores_db + 2  # +2 for system/overhead
        
        return {
            'app_instances': app_instances,
            'app_memory_total_mb': app_memory_total,
            'app_cpu_cores': cpu_cores_app,
            'db_instances': db_instances,
            'db_connections_pool': db_pool_size,
            'db_memory_gb': max(4, int(db_connections / 100)),
            'db_cpu_cores': cpu_cores_db,
            'redis_memory_gb': redis_memory_gb,
            'redis_instances': 1,
            'total_cpu_cores': cpu_cores_total,
        }
    
    def estimate_costs(self):
        """Estimate AWS infrastructure costs (monthly)."""
        resources = self.estimate_resources()
        load = self.calculate_peak_load()
        
        # AWS pricing (rough estimates)
        costs = {
            'app_compute': {
                'description': f"{resources['app_instances']} x c6i.2xlarge instances",
                'monthly_usd': resources['app_instances'] * 336,  # ~$0.34/hr
            },
            'rds_postgres': {
                'description': f"db.r6i.2xlarge ({resources['db_instances']} instances)",
                'monthly_usd': resources['db_instances'] * 2000,
            },
            'elasticache_redis': {
                'description': f"cache.m6g.large x {resources['redis_instances']} nodes",
                'monthly_usd': resources['redis_instances'] * 150,
            },
            'data_transfer': {
                'description': f"~{int(load['peak_payment_rps'] * 1)} GB/month",
                'monthly_usd': 1000,
            },
            'backup_storage': {
                'description': "Daily snapshots, 30-day retention",
                'monthly_usd': 500,
            },
        }
        
        total = sum(c['monthly_usd'] for c in costs.values())
        
        return costs, total
    
    def print_report(self):
        """Print capacity planning report."""
        load = self.calculate_peak_load()
        resources = self.estimate_resources()
        costs, total_cost = self.estimate_costs()
        
        print(f"\n{'='*70}")
        print(f"CAPACITY PLANNING REPORT: {self.target_users:,} Active Users")
        print(f"{'='*70}\n")
        
        print(f"PEAK LOAD ESTIMATION:")
        print(f"  Daily Active Users:     {int(load['daily_active_users']):,}")
        print(f"  Concurrent Sessions:    {int(load['concurrent_users']):,}")
        print(f"  Peak Payment RPS:       {int(load['peak_payment_rps']):,}")
        print(f"  Webhook RPS:            {int(load['webhook_rps']):,}")
        print(f"  Concurrent Queries:     {int(load['concurrent_queries']):,}")
        
        print(f"\nRESOURCE REQUIREMENTS:")
        print(f"  App Instances:          {resources['app_instances']}")
        print(f"    Memory:               {int(resources['app_memory_total_mb']):,} MB")
        print(f"    CPU:                  {resources['app_cpu_cores']:.1f} cores")
        
        print(f"  Database Instances:     {resources['db_instances']}")
        print(f"    Connection Pool:      {int(resources['db_connections_pool'])}")
        print(f"    Memory:               {int(resources['db_memory_gb'])} GB")
        print(f"    CPU:                  {resources['db_cpu_cores']} cores")
        
        print(f"  Redis Cache:")
        print(f"    Memory:               {resources['redis_memory_gb']:.1f} GB")
        print(f"    Instances:            {resources['redis_instances']}")
        
        print(f"  Total CPU Cores:        {int(resources['total_cpu_cores'])}")
        
        print(f"\nCOST ESTIMATION (Monthly):")
        for component, cost_data in costs.items():
            print(f"  {component.replace('_', ' ').title()}:")
            print(f"    {cost_data['description']}")
            print(f"    ${cost_data['monthly_usd']:,.0f}")
        
        print(f"\n  {'TOTAL MONTHLY COST':40} ${total_cost:,.0f}")
        print(f"  Annual Cost:            ${total_cost * 12:,.0f}")
        
        print(f"\nOPTIMIZATION RECOMMENDATIONS:")
        print(f"  1. Use Reserved Instances (3-year): ~40% savings")
        print(f"     Estimated annual cost: ${total_cost * 12 * 0.60:,.0f}")
        print(f"  2. Enable RDS Aurora autoscaling for read replicas")
        print(f"  3. Enable ElastiCache auto-failover and cluster mode")
        print(f"  4. Implement CloudFront CDN for static assets")
        print(f"  5. Use S3 for receipt blob storage (vs. RDS)")
        
        print(f"\n{'='*70}\n")

if __name__ == '__main__':
    model = CapacityModel()
    model.print_report()
    
    # Optionally save to JSON
    if len(sys.argv) > 1 and sys.argv[1] == '--save':
        output = {
            'target_users': model.target_users,
            'assumptions': model.assumptions,
            'peak_load': model.calculate_peak_load(),
            'resources': model.estimate_resources(),
        }
        with open('capacity-model.json', 'w') as f:
            json.dump(output, f, indent=2)
        print("Saved to capacity-model.json")
