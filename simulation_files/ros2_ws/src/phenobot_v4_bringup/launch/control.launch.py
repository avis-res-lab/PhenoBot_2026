from launch import LaunchDescription
from launch.actions import DeclareLaunchArgument, IncludeLaunchDescription
from launch.actions import RegisterEventHandler
from launch.conditions import IfCondition
from launch.event_handlers import OnProcessExit
from launch.launch_description_sources import PythonLaunchDescriptionSource
from launch.substitutions import Command, EqualsSubstitution, FindExecutable
from launch.substitutions import IfElseSubstitution, LaunchConfiguration
from launch.substitutions import PathJoinSubstitution
from launch_ros.actions import Node
from launch_ros.parameter_descriptions import ParameterValue
from launch_ros.substitutions import FindPackageShare


def generate_launch_description():
    package_share = FindPackageShare('phenobot_v4_bringup')
    ros_gz_sim_share = FindPackageShare('ros_gz_sim')

    xacro_file = PathJoinSubstitution(
        [package_share, 'urdf', 'PhenoBot_v4.urdf.xacro']
    )
    controllers_file = LaunchConfiguration('controllers_file')
    bridge_config = PathJoinSubstitution(
        [package_share, 'config', 'ros_gz_bridge.yaml']
    )
    rviz_config = PathJoinSubstitution(
        [package_share, 'config', 'phenobot_control.rviz']
    )
    ps4_config = PathJoinSubstitution(
        [package_share, 'config', 'ps4_controller.yaml']
    )
    world_file = LaunchConfiguration('world')
    physics_engine = LaunchConfiguration('physics_engine')

    spawn_x = LaunchConfiguration('x')
    spawn_y = LaunchConfiguration('y')
    spawn_z = LaunchConfiguration('z')
    spawn_roll = LaunchConfiguration('roll')
    spawn_pitch = LaunchConfiguration('pitch')
    spawn_yaw = LaunchConfiguration('yaw')
    headless = LaunchConfiguration('headless')
    use_rviz = LaunchConfiguration('use_rviz')
    joy_device_id = LaunchConfiguration('joy_device_id')

    robot_description = ParameterValue(
        Command(
            [
                FindExecutable(name='xacro'),
                ' ',
                xacro_file,
                ' use_ros2_control:=true',
                ' controllers_file:=',
                controllers_file,
            ]
        ),
        value_type=str,
    )

    gazebo = IncludeLaunchDescription(
        PythonLaunchDescriptionSource(
            PathJoinSubstitution(
                [ros_gz_sim_share, 'launch', 'gz_sim.launch.py']
            )
        ),
        launch_arguments={
            'gz_args': [
                IfElseSubstitution(
                    headless,
                    if_value='-s ',
                    else_value='',
                ),
                '-r -v 4 --physics-engine ',
                physics_engine,
                ' ',
                world_file,
            ],
            'on_exit_shutdown': 'true',
        }.items(),
    )

    robot_state_publisher = Node(
        package='robot_state_publisher',
        executable='robot_state_publisher',
        name='robot_state_publisher',
        output='screen',
        parameters=[
            {'robot_description': robot_description},
            {'use_sim_time': True},
        ],
    )

    ros_gz_bridge = Node(
        package='ros_gz_bridge',
        executable='parameter_bridge',
        name='ros_gz_bridge',
        output='screen',
        parameters=[
            {'config_file': bridge_config},
            {'use_sim_time': True},
        ],
        remappings=[('/joint_states', '/gazebo_joint_states')],
    )

    spawn_robot = Node(
        package='ros_gz_sim',
        executable='create',
        name='spawn_phenobot_v4',
        output='screen',
        parameters=[
            {
                'name': 'phenobot_v4',
                'topic': '/robot_description',
                'allow_renaming': False,
                'x': ParameterValue(spawn_x, value_type=float),
                'y': ParameterValue(spawn_y, value_type=float),
                'z': ParameterValue(spawn_z, value_type=float),
                'R': ParameterValue(spawn_roll, value_type=float),
                'P': ParameterValue(spawn_pitch, value_type=float),
                'Y': ParameterValue(spawn_yaw, value_type=float),
            }
        ],
    )

    joint_state_broadcaster_spawner = Node(
        package='controller_manager',
        executable='spawner',
        arguments=[
            'joint_state_broadcaster',
            '--controller-manager',
            '/controller_manager',
            '--controller-manager-timeout',
            '30',
        ],
        output='screen',
    )

    diff_drive_controller_spawner = Node(
        package='controller_manager',
        executable='spawner',
        arguments=[
            'diff_drive_controller',
            '--controller-manager',
            '/controller_manager',
            '--controller-manager-timeout',
            '30',
            '--param-file',
            controllers_file,
        ],
        output='screen',
    )

    rviz = Node(
        package='rviz2',
        executable='rviz2',
        name='rviz2',
        output='screen',
        arguments=['-d', rviz_config],
        parameters=[{'use_sim_time': True}],
        condition=IfCondition(use_rviz),
    )

    keyboard_teleop = Node(
        package='teleop_twist_keyboard',
        executable='teleop_twist_keyboard',
        name='teleop_twist_keyboard',
        output='screen',
        prefix=['gnome-terminal --wait --'],
        parameters=[
            {
                'stamped': True,
                'frame_id': 'base_footprint',
                'speed': 0.5,
                'turn': 1.0,
                'use_sim_time': True,
            }
        ],
        remappings=[
            ('cmd_vel', '/diff_drive_controller/cmd_vel'),
        ],
        condition=IfCondition(
            EqualsSubstitution(LaunchConfiguration('teleop'), 'keyboard')
        ),
    )

    joy_node = Node(
        package='joy',
        executable='joy_node',
        name='joy_node',
        output='screen',
        parameters=[
            ps4_config,
            {
                'device_id': ParameterValue(
                    joy_device_id, value_type=int
                ),
                'use_sim_time': True,
            },
        ],
        condition=IfCondition(
            EqualsSubstitution(LaunchConfiguration('teleop'), 'joy')
        ),
    )

    ps4_teleop = Node(
        package='phenobot_v4_bringup',
        executable='ps4_teleop',
        name='ps4_teleop',
        output='screen',
        parameters=[ps4_config, {'use_sim_time': True}],
        remappings=[
            ('cmd_vel', '/diff_drive_controller/cmd_vel'),
        ],
        condition=IfCondition(
            EqualsSubstitution(LaunchConfiguration('teleop'), 'joy')
        ),
    )

    start_joint_state_broadcaster = RegisterEventHandler(
        OnProcessExit(
            target_action=spawn_robot,
            on_exit=[joint_state_broadcaster_spawner],
        )
    )
    start_diff_drive_controller = RegisterEventHandler(
        OnProcessExit(
            target_action=joint_state_broadcaster_spawner,
            on_exit=[diff_drive_controller_spawner],
        )
    )
    start_user_interfaces = RegisterEventHandler(
        OnProcessExit(
            target_action=diff_drive_controller_spawner,
            on_exit=[rviz, keyboard_teleop, joy_node, ps4_teleop],
        )
    )

    return LaunchDescription(
        [
            DeclareLaunchArgument(
                'controllers_file',
                default_value=PathJoinSubstitution(
                    [package_share, 'config', 'controllers.yaml']
                ),
                description='Controller parameter file.',
            ),
            DeclareLaunchArgument(
                'x', default_value='0.0', description='Spawn X position.'
            ),
            DeclareLaunchArgument(
                'y', default_value='0.0', description='Spawn Y position.'
            ),
            DeclareLaunchArgument(
                'z', default_value='0.0', description='Spawn Z position.'
            ),
            DeclareLaunchArgument(
                'roll', default_value='0.0', description='Spawn roll angle.'
            ),
            DeclareLaunchArgument(
                'pitch', default_value='0.0', description='Spawn pitch angle.'
            ),
            DeclareLaunchArgument(
                'yaw', default_value='0.0', description='Spawn yaw angle.'
            ),
            DeclareLaunchArgument(
                'headless',
                default_value='false',
                description='Run the Gazebo server without its GUI.',
            ),
            DeclareLaunchArgument(
                'world',
                default_value=PathJoinSubstitution(
                    [package_share, 'worlds', 'agriculture.world']
                ),
                description='Absolute path to the Gazebo world file.',
            ),
            DeclareLaunchArgument(
                'physics_engine',
                default_value='gz-physics-dartsim-plugin',
                description='Gazebo physics engine plugin.',
            ),
            DeclareLaunchArgument(
                'use_rviz',
                default_value='true',
                description='Start RViz with the PhenoBot configuration.',
            ),
            DeclareLaunchArgument(
                'teleop',
                default_value='keyboard',
                choices=['keyboard', 'joy', 'none'],
                description='Select keyboard, PS4 joystick, or no teleop.',
            ),
            DeclareLaunchArgument(
                'joy_device_id',
                default_value='0',
                description='SDL joystick device index used by joy_node.',
            ),
            start_joint_state_broadcaster,
            start_diff_drive_controller,
            start_user_interfaces,
            gazebo,
            robot_state_publisher,
            ros_gz_bridge,
            spawn_robot,
        ]
    )
