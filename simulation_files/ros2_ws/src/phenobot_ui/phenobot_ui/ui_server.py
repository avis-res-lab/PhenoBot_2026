import threading
import time

from flask import Flask, jsonify, render_template, request
import rclpy
from rclpy.executors import SingleThreadedExecutor
from rclpy.node import Node

from phenobot_interfaces.msg import RobotStatus


app = Flask(__name__)

STATUS_LOCK = threading.Lock()
STATUS = {
    'connected': False,
    'battery_percentage': 0.0,
    'motor_enabled': [False, False, False, False],
    'motor_status': ['UNKNOWN', 'UNKNOWN', 'UNKNOWN', 'UNKNOWN'],
    'imu_status': 'UNKNOWN',
    'odometry_status': 'UNKNOWN',
    'emergency_stop': False,
    'robot_mode': 'UNKNOWN',
    'fault_message': '',
    'last_update_monotonic': 0.0,
}


class UiRosNode(Node):
    def __init__(self):
        super().__init__('phenobot_ui')
        self.create_subscription(RobotStatus, '/robot_status', self.status_callback, 10)
        self.get_logger().info('Listening to /robot_status')

    def status_callback(self, msg: RobotStatus):
        with STATUS_LOCK:
            STATUS.update({
                'connected': True,
                'battery_percentage': round(float(msg.battery_percentage), 1),
                'motor_enabled': list(msg.motor_enabled),
                'motor_status': list(msg.motor_status),
                'imu_status': msg.imu_status,
                'odometry_status': msg.odometry_status,
                'emergency_stop': bool(msg.emergency_stop),
                'robot_mode': msg.robot_mode,
                'fault_message': msg.fault_message,
                'last_update_monotonic': time.monotonic(),
            })


@app.route('/')
def index():
    return render_template('index.html')


@app.route('/api/status')
def api_status():
    with STATUS_LOCK:
        data = dict(STATUS)

    age = time.monotonic() - data['last_update_monotonic'] if data['last_update_monotonic'] else 999.0
    data['connected'] = data['connected'] and age < 2.0
    data['age_seconds'] = round(age, 2)
    data.pop('last_update_monotonic', None)
    return jsonify(data)


@app.route('/api/motors', methods=['POST'])
def motors():
    payload = request.get_json(silent=True) or {}
    enable = bool(payload.get('enable', False))
    print(f'[DEMO CONTROL] set motor enable -> {enable}')
    return jsonify({'ok': True, 'demo': True, 'message': f'Motor enable={enable} requested'})


@app.route('/api/reset_odometry', methods=['POST'])
def reset_odometry():
    print('[DEMO CONTROL] reset odometry requested')
    return jsonify({'ok': True, 'demo': True, 'message': 'Reset odometry requested'})


@app.route('/api/emergency_stop', methods=['POST'])
def emergency_stop():
    print('[DEMO CONTROL] emergency stop requested')
    return jsonify({'ok': True, 'demo': True, 'message': 'Emergency stop requested'})


@app.route('/api/jog', methods=['POST'])
def jog():
    payload = request.get_json(silent=True) or {}
    direction = payload.get('direction', 'unknown')
    amount = payload.get('amount', 0.1)
    print(f'[DEMO CONTROL] jog -> direction={direction}, amount={amount}')
    return jsonify({'ok': True, 'demo': True, 'message': f'Jog {direction} requested'})


def ros_spin():
    rclpy.init(args=None)
    node = UiRosNode()
    executor = SingleThreadedExecutor()
    executor.add_node(node)
    try:
        executor.spin()
    finally:
        executor.shutdown()
        node.destroy_node()
        rclpy.shutdown()


def main():
    ros_thread = threading.Thread(target=ros_spin, daemon=True)
    ros_thread.start()
    app.run(host='0.0.0.0', port=5000, debug=False, use_reloader=False)


if __name__ == '__main__':
    main()
