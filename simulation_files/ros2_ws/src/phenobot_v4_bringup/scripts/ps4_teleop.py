#!/usr/bin/python3

from geometry_msgs.msg import TwistStamped
import rclpy
from rclpy.node import Node
from sensor_msgs.msg import Joy


class Ps4Teleop(Node):
    """Convert the PhenoBot PS4 controller layout into safe velocity commands."""

    def __init__(self):
        super().__init__('ps4_teleop')

        self.left_trigger_axis = self.declare_parameter(
            'left_trigger_axis', 2
        ).value
        self.right_trigger_axis = self.declare_parameter(
            'right_trigger_axis', 5
        ).value
        self.yaw_axis = self.declare_parameter('yaw_axis', 3).value
        self.deadman_button = self.declare_parameter(
            'deadman_button', 5
        ).value
        self.max_linear_speed = self.declare_parameter(
            'max_linear_speed', 0.5
        ).value
        self.yaw_scale = self.declare_parameter('yaw_scale', 1.0).value
        self.yaw_deadzone = self.declare_parameter(
            'yaw_deadzone', 0.1
        ).value
        self.joy_timeout = self.declare_parameter(
            'joy_timeout', 0.25
        ).value
        self.frame_id = self.declare_parameter(
            'frame_id', 'base_footprint'
        ).value

        self.publisher = self.create_publisher(TwistStamped, 'cmd_vel', 10)
        self.subscription = self.create_subscription(
            Joy, 'joy', self.joy_callback, 10
        )

        self.last_joy_time = None
        self.motion_enabled = False
        self.invalid_layout_reported = False
        self.watchdog = self.create_timer(0.05, self.watchdog_callback)

    @staticmethod
    def clamp(value, minimum, maximum):
        return max(minimum, min(value, maximum))

    @classmethod
    def trigger_position(cls, raw_value):
        """Map a trigger from released=1 to pressed=-1 into the range [0, 1]."""
        return cls.clamp((1.0 - raw_value) / 2.0, 0.0, 1.0)

    def publish_command(self, linear_x=0.0, angular_z=0.0):
        command = TwistStamped()
        command.header.stamp = self.get_clock().now().to_msg()
        command.header.frame_id = self.frame_id
        command.twist.linear.x = float(linear_x)
        command.twist.angular.z = float(angular_z)
        self.publisher.publish(command)

    def layout_is_valid(self, message):
        highest_axis = max(
            self.left_trigger_axis,
            self.right_trigger_axis,
            self.yaw_axis,
        )
        valid = (
            highest_axis < len(message.axes)
            and self.deadman_button < len(message.buttons)
        )
        if not valid and not self.invalid_layout_reported:
            self.get_logger().error(
                'Joy message is smaller than the configured PS4 axis/button '
                'indices; publishing zero velocity.'
            )
            self.invalid_layout_reported = True
        elif valid:
            self.invalid_layout_reported = False
        return valid

    def joy_callback(self, message):
        self.last_joy_time = self.get_clock().now()

        if not self.layout_is_valid(message):
            self.motion_enabled = False
            self.publish_command()
            return

        deadman_pressed = bool(message.buttons[self.deadman_button])
        if not deadman_pressed:
            self.motion_enabled = False
            self.publish_command()
            return

        left_trigger = self.trigger_position(
            message.axes[self.left_trigger_axis]
        )
        right_trigger = self.trigger_position(
            message.axes[self.right_trigger_axis]
        )
        linear_x = self.max_linear_speed * (
            right_trigger - left_trigger
        )

        yaw_input = self.clamp(message.axes[self.yaw_axis], -1.0, 1.0)
        if abs(yaw_input) < self.yaw_deadzone:
            yaw_input = 0.0
        angular_z = self.yaw_scale * yaw_input

        self.motion_enabled = True
        self.publish_command(linear_x, angular_z)

    def watchdog_callback(self):
        if not self.motion_enabled or self.last_joy_time is None:
            return

        elapsed = (self.get_clock().now() - self.last_joy_time).nanoseconds
        if elapsed > self.joy_timeout * 1e9:
            self.motion_enabled = False
            self.publish_command()
            self.get_logger().warn(
                'Joystick messages timed out; commanding zero velocity.'
            )


def main(args=None):
    rclpy.init(args=args)
    node = Ps4Teleop()
    try:
        rclpy.spin(node)
    except KeyboardInterrupt:
        pass
    finally:
        if rclpy.ok():
            node.publish_command()
        node.destroy_node()
        if rclpy.ok():
            rclpy.shutdown()


if __name__ == '__main__':
    main()
