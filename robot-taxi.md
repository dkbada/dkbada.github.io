---
title: Autonomous robot taxi
---

[Home](./)

**April to June 2026 · ROS 2, Python, LiDAR, Raspberry Pi**

*This was a Caltech course project, so the code is private. I'm happy to talk through it.*

## The task

Several robots share one arena and compete for ride requests broadcast over ROS. Each ride has a point value and a deadline. A robot has to choose a ride, drive to the pickup, scan its marker by camera, and deliver on time without hitting walls or other robots.

## What I built

I wrote the ROS 2 software from scratch: more than 10 nodes and about 5,000 lines of Python.

- **Localization:** LiDAR scans combined with wheel and gyro odometry.
- **Planning:** an A* planner that reroutes when another robot blocks the way.
- **Ride selection:** weighs how far away each ride is when choosing the next one.
- **Pickup check:** finds and scans the passenger's marker with the camera.

## How it fits together

1. LiDAR, wheel encoders and gyro feed localization, which estimates where the robot is.
2. Ride requests and the robot's position feed ride selection, which picks a goal.
3. The planner finds a route to that goal and updates it as other robots move.
4. The drive controller follows the route, and the camera confirms the pickup.
