import math

import rclpy
from rclpy.node import Node

from phenobot_interfaces.msg import RobotStatus


class DemoStatusPublisher(Node):
    def __init__(self):
        super().__init__('demo_status_publisher')
        self.publisher = self.create_publisher(RobotStatus, '/robot_status', 10)
        self.start_time = self.get_clock().now()
        self.timer = self.create_timer(0.5, self.publish_status)
        self.get_logger().info('Publishing demo /robot_status at 2 Hz')

    def publish_status(self):
        now = self.get_clock().now()
        elapsed = (now - self.start_time).nanoseconds / 1e9

        msg = RobotStatus()
        msg.stamp = now.to_msg()

        # Slowly changing fake battery value so you can see the UI update.
        msg.battery_percentage = float(78.0 + 4.0 * math.sin(elapsed / 8.0))
        msg.motor_enabled = [True, True, True, True]
        msg.motor_status = ['OK', 'OK', 'OK', 'OK']
        msg.imu_status = 'OK'
        msg.odometry_status = 'OK'
        msg.emergency_stop = False
        msg.robot_mode = 'IDLE'
        msg.fault_message = ''

        self.publisher.publish(msg)


def main(args=None):
    rclpy.init(args=args)
    node = DemoStatusPublisher()
    try:
        rclpy.spin(node)
    except KeyboardInterrupt:
        pass
    finally:
        node.destroy_node()
        rclpy.shutdown()


if __name__ == '__main__':
    main()
