pipeline {
    agent any
    stages {
        stage('Install') {
            steps {
                sh 'node --version && npm --version'
                sh 'npm ci --engine-strict --ignore-scripts --no-audit'
            }
        }
        stage('Functional contract') {
            steps {
                script {
                    def output = "artifacts/build-${env.BUILD_NUMBER}"
                    def report = "${output}/newman.xml"
                    if (fileExists(output)) {
                        error("Report directory already exists: ${output}")
                    }
                    try {
                        sh 'npm test'
                    } finally {
                        if (fileExists(report)) {
                            junit testResults: report
                            archiveArtifacts artifacts: report
                        }
                    }
                }
            }
        }
        stage('Assertion regression checks') {
            steps { sh 'npm run test:regression' }
        }
    }
}
