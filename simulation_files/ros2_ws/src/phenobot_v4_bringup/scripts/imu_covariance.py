#!/usr/bin/python3
"""Attach simulated noise variances and mark absolute attitude unavailable."""
import rclpy
from rclpy.node import Node
from rclpy.qos import qos_profile_sensor_data
from sensor_msgs.msg import Imu


class ImuCovariance(Node):
    def __init__(self):
        super().__init__('imu_covariance')
        self.publisher = self.create_publisher(Imu, '/imu/data', qos_profile_sensor_data)
        self.subscription = self.create_subscription(
            Imu, '/imu/raw', self.callback, qos_profile_sensor_data)

    def callback(self, message):
        # Variances match stddev squared in urdf/macros/imu.xacro.
        message.angular_velocity_covariance = [
            0.0001, 0., 0., 0., 0.0001, 0., 0., 0., 0.0001]
        message.linear_acceleration_covariance = [0.01, 0., 0., 0., 0.01, 0., 0., 0., 0.01]
        message.orientation_covariance = [-1., 0., 0., 0., 0., 0., 0., 0., 0.]
        self.publisher.publish(message)


def main(args=None):
    rclpy.init(args=args)
    node = ImuCovariance()
    try:
        rclpy.spin(node)
    except KeyboardInterrupt:
        pass
    finally:
        node.destroy_node()
        if rclpy.ok():
            rclpy.shutdown()


if __name__ == '__main__':
    main()
