from glob import glob
import os
from setuptools import find_packages, setup

package_name = 'phenobot_ui'

setup(
    name=package_name,
    version='0.0.2',
    packages=find_packages(),
    data_files=[
        ('share/ament_index/resource_index/packages', ['resource/' + package_name]),
        ('share/' + package_name, ['package.xml']),
        (os.path.join('share', package_name, 'launch'), glob('launch/*.launch.py')),
        (os.path.join('share', package_name, 'templates'), glob('phenobot_ui/templates/*')),
        (os.path.join('share', package_name, 'static'), glob('phenobot_ui/static/*.*')),
        (os.path.join('share', package_name, 'static', 'models'), glob('phenobot_ui/static/models/*')),
    ],
    package_data={
        package_name: [
            'templates/*',
            'static/*',
            'static/models/*',
        ],
    },
    install_requires=['setuptools'],
    zip_safe=False,
    maintainer='PhenoBot Developer',
    maintainer_email='dev@example.com',
    description='Flask-based local HMI for PhenoBot.',
    license='MIT',
    entry_points={
        'console_scripts': [
            'ui_server = phenobot_ui.ui_server:main',
            'demo_status_publisher = phenobot_ui.demo_status_publisher:main',
        ],
    },
)
